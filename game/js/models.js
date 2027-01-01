import * as THREE from 'three';
import { NEO, makeNeo, neoAcc, drawCarNeo, drawCarSlim, drawCarNeedle, drawCarDuo } from './cluneo.js';
import { crispTex } from './sharp.js';
import { season } from './trees.js';
import { GEO, mx, Merger, clamp, smooth, canvasTex, roundRect } from './util.js';
import { LIVERY_BY_ID } from './data.js';
import { makeBusTablet, addBusTablet } from './bustab.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ===== 공용 재질 =====
export const MAT = {
  glass: new THREE.MeshStandardMaterial({ color: 0x18222a, metalness: 0.4, roughness: 0.05, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
  glassOut: new THREE.MeshStandardMaterial({ color: 0x0a1016, metalness: 0.55, roughness: 0.06, transparent: true, opacity: 0.56, side: THREE.FrontSide, depthWrite: false }), // 밖에서 본 버스 유리 (바깥 면만: 안에서는 맑게)
  doorGlass: new THREE.MeshStandardMaterial({ color: 0x1b252b, metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  black: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.75, metalness: 0.1 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.45, metalness: 0.4 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.18, metalness: 1 }),
  interior: new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.9 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x30343c, roughness: 0.95 }),
  wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0x9aa8b6, metalness: 1, roughness: 0.04 }),
  busFloor: new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.95 }),
  busCeil: new THREE.MeshStandardMaterial({ color: 0xd9dcdf, roughness: 0.9, side: THREE.DoubleSide }),
  pole: new THREE.MeshStandardMaterial({ color: 0x1f5fe0, roughness: 0.3, metalness: 0.35 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.8 }),
  handle: new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.5 }),
  bell: new THREE.MeshStandardMaterial({ color: 0xd9221c, roughness: 0.4, emissive: 0x400000 }),
  seatBlue: new THREE.MeshStandardMaterial({ color: 0x3a56a0, roughness: 0.95 }),
  seatPink: new THREE.MeshStandardMaterial({ color: 0xe0628a, roughness: 0.95 }),
  seatOrange: new THREE.MeshStandardMaterial({ color: 0xe0782c, roughness: 0.95 }),
  under: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.95 }),
  grey: new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.5, metalness: 0.3 }),
  cabinLight: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0.6 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x113322, emissive: 0x22dd77, emissiveIntensity: 0.8 }),
};
// 밤에 AI 차량 전조등이 함께 켜지도록 공유
export const AI_HEAD = new THREE.MeshStandardMaterial({ color: 0xeeeeee, emissive: 0xfff3d6, emissiveIntensity: 0.15, roughness: 0.2 });

// 반사(환경맵) — main에서 렌더러가 만들어지면 채워 넣음
export const ENV = { map: null };
const paintCache = new Map();
let _mirG = null;
function mirGeo() { // 버스 바깥 거울: 둥근 네모 유리(그림 좌표 0~1) · 틀(앞쪽으로 불룩)
  if (_mirG) return _mirG;
  const rr = (w, h, r) => { const q = new THREE.Shape(), x = w / 2, y = h / 2; q.moveTo(-x + r, -y); q.lineTo(x - r, -y); q.quadraticCurveTo(x, -y, x, -y + r); q.lineTo(x, y - r); q.quadraticCurveTo(x, y, x - r, y); q.lineTo(-x + r, y); q.quadraticCurveTo(-x, y, -x, y - r); q.lineTo(-x, -y + r); q.quadraticCurveTo(-x, -y, -x + r, -y); return q; };
  const box = new THREE.ExtrudeGeometry(rr(0.27, 0.59, 0.06), { depth: 0.035, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.028, bevelSegments: 3, curveSegments: 4 }); box.translate(0, 0, 0.032);
  box.setIndex([...Array(box.attributes.position.count).keys()]); box.clearGroups();
  const face = new THREE.ShapeGeometry(rr(0.28, 0.6, 0.065), 5), p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i) / 0.28 + 0.5, p.getY(i) / 0.6 + 0.5); p.setXY(i, p.getX(i) / 0.28, p.getY(i) / 0.6); }
  return (_mirG = { box, face });
}
export function paintMat(hex) {
  if (!paintCache.has(hex)) {
    const m = new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMap: ENV.map, envMapIntensity: 1.1 });
    paintCache.set(hex, m);
  }
  return paintCache.get(hex);
}
export function applyEnv(map) {
  ENV.map = map;
  for (const m of paintCache.values()) { m.envMap = map; m.needsUpdate = true; }
  for (const k of ['glass', 'glassOut', 'doorGlass', 'chrome', 'trim', 'mirror', 'wheel']) { MAT[k].envMap = map; MAT[k].needsUpdate = true; }
}
export function setEnvIntensity(v) {
  for (const m of paintCache.values()) m.envMapIntensity = 1.1 * v;
  for (const k of ['glass', 'glassOut', 'doorGlass', 'chrome', 'trim', 'mirror', 'wheel']) MAT[k].envMapIntensity = v;
}
function lightMats(shared) {
  return {
    head: shared ? AI_HEAD : new THREE.MeshStandardMaterial({ color: 0xeeeeee, emissive: 0xfff3d6, emissiveIntensity: 0.15, roughness: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xa30d10, emissive: 0xff1414, emissiveIntensity: 0.12, roughness: 0.3 }),
    indL: new THREE.MeshStandardMaterial({ color: 0x6a4000, emissive: 0xffa000, emissiveIntensity: 0, roughness: 0.3 }),
    indR: new THREE.MeshStandardMaterial({ color: 0x6a4000, emissive: 0xffa000, emissiveIntensity: 0, roughness: 0.3 }),
    rev: new THREE.MeshStandardMaterial({ color: 0xbbbbbb, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3 }),
  };
}

// ===== 멀리 보이는 AI 차: 부품을 한 덩어리로 합치기 =====
// 차 한 대에 재질이 10가지쯤이라 그리기 횟수가 많았어요 → 색을 꼭짓점에 구워서 1번에 그려요 (브레이크등 · 번호판만 따로)
const LOD_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
const PED_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
const _m4 = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _c = new THREE.Color();
// 같은 차종 · 같은 색은 합친 모양을 하나만 만들어 같이 씀 (태블릿 메모리 절약)
const FLAT_CACHE = new Map();
export function flattenLod(obj, keep = [], skip = [], key = null) {
  const g = obj.group; g.updateMatrixWorld(true);
  _inv.copy(g.matrixWorld).invert();
  const cached = key && FLAT_CACHE.get(key);
  const geos = [], kill = [];
  g.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    if (skip.length) for (let a = o; a && a !== g; a = a.parent) if (skip.includes(a)) return;
    const m = o.material;
    if (m.map || keep.includes(m) || (m.transparent && m !== MAT.glass)) return;
    if (cached) { kill.push(o); return; }
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.applyMatrix4(_m4.multiplyMatrices(_inv, o.matrixWorld));
    const n = geo.attributes.position.count, old = geo.attributes.color, arr = new Float32Array(n * 3);
    _c.copy(m.color || _c.set(0xffffff));
    if (m === MAT.glass) _c.setRGB(0.05, 0.07, 0.09);
    for (let i = 0; i < n; i++) { const r = old ? old.getX(i) : 1, gg = old ? old.getY(i) : 1, b = old ? old.getZ(i) : 1; arr[i * 3] = _c.r * r; arr[i * 3 + 1] = _c.g * gg; arr[i * 3 + 2] = _c.b * b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    geos.push(geo); kill.push(o);
  });
  let merged = cached;
  if (!merged) {
    if (geos.length < 2) return;
    merged = mergeGeometries(geos, false); geos.forEach((x) => x.dispose());
    if (!merged) return;
    { const q = mergeVertices(merged, 1e-4); merged.dispose(); merged = q; } // 겹치는 꼭짓점을 합쳐 메모리 · 계산을 줄임 (태블릿)
    if (key) FLAT_CACHE.set(key, merged);
  }
  for (const o of kill) { o.parent.remove(o); if (!Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); }
  const mesh = new THREE.Mesh(merged, LOD_MAT); g.add(mesh);
}

// 관절 단위로 메쉬를 하나로 합침 (보행자: 16개 → 7개 드로콜)
export function flattenSegments(root, pivots) {
  for (const c of [root, ...pivots]) {
    const geos = [], kill = [];
    for (const o of c.children) {
      if (!o.isMesh || Array.isArray(o.material) || o.material.map || o.material.transparent) continue;
      o.updateMatrix();
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
      geo.applyMatrix4(o.matrix);
      const n = geo.attributes.position.count, arr = new Float32Array(n * 3); _c.copy(o.material.color || _c.set(0xffffff));
      for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3)); geos.push(geo); kill.push(o);
    }
    if (geos.length < 2) { geos.forEach((x) => x.dispose()); continue; }
    const merged = mergeGeometries(geos, false); geos.forEach((x) => x.dispose()); if (!merged) continue;
    for (const o of kill) c.remove(o);
    const m = new THREE.Mesh(merged, PED_MAT); m.castShadow = c === root || pivots.indexOf(c) < 4; c.add(m);
  }
}

// ===== 번호판 =====
const HANGUL_CAR = '가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주하허호';
const HANGUL_BUS = '바사아자';
export function randomPlate(kind = 'car') {
  const r = (n) => Math.floor(Math.random() * n);
  if (kind === 'bus') return `${70 + r(9)}${HANGUL_BUS[r(4)]} ${String(1000 + r(9000))}`;
  return `${100 + r(299)}${HANGUL_CAR[r(HANGUL_CAR.length)]} ${String(1000 + r(9000))}`;
}
const plateCache = new Map();
export function plateMat(text, kind) {
  const key = text + '|' + kind;
  if (plateCache.has(key)) return plateCache.get(key);
  const bg = kind === 'bus' ? '#f4c51c' : kind === 'ev' ? '#bfe2f5' : '#f7f7f7';
  const tex = canvasTex(256, 56, (g, w, h) => {
    g.fillStyle = bg; roundRect(g, 1, 1, w - 2, h - 2, 6); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 3; roundRect(g, 3, 3, w - 6, h - 6, 5); g.stroke();
    if (kind === 'ev') { g.fillStyle = '#1d5fa0'; g.fillRect(8, 10, 12, 36); }
    g.fillStyle = '#111'; g.font = '900 38px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2 + (kind === 'ev' ? 8 : 0), h / 2 + 2, w - 26);
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  plateCache.set(key, m);
  return m;
}

// ===== LED 행선판 =====
export function makeLED(w, h, opts = {}) {
  const tex = canvasTex(w, h, () => {});
  const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1, map: tex, roughness: 0.6 });
  const api = {
    mat, tex,
    set(parts) {
      const g = tex.userData.ctx;
      g.fillStyle = '#050505'; g.fillRect(0, 0, w, h);
      let x = 6;
      g.textBaseline = 'middle';
      for (const p of parts) {
        const fs = Math.round(h * (p.size || 0.72));
        g.font = `900 ${fs}px "Noto Sans KR", sans-serif`;
        const tw = Math.min(g.measureText(p.text).width, p.max || w);
        if (p.box) { g.fillStyle = p.box; g.fillRect(x - 3, 3, tw + 8, h - 6); g.fillStyle = '#fff'; }
        else g.fillStyle = p.color || '#ffb21a';
        g.fillText(p.text, x + (p.box ? 1 : 0), h / 2 + 1, p.max || w);
        x += tw + (p.gap ?? 14);
      }
      // LED 도트 느낌
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let yy = 0; yy < h; yy += 3) g.fillRect(0, yy, w, 1);
      for (let xx = 0; xx < w; xx += 3) g.fillRect(xx, 0, 1, h);
      tex.needsUpdate = true;
    },
  };
  api.set(opts.parts || [{ text: '' }]);
  return api;
}

// ===== 계기판 (실시간 캔버스) =====
// acc: 계기판 포인트 색 (차마다 · 고른 디자인마다 달라요)
export function makeDash(isBus, analog = false, slim = false, acc = '#36d1c4', duo = false) {
  const TR = (t) => (globalThis.HP_I18N ? HP_I18N.tr(t) : t), trip = { t0: 0, last: 0, use: 0 }; // 이번 주행: 걸린 시간 · 쓴 연료(어림)
  const W = 512, H = slim ? 88 : 256, SC = globalThis.__rkLite ? 2 : 3; // 태블릿: 그림을 조금 작게 (운전석에서 3D 계기판을 자주 다시 올리므로)
  const tex = canvasTex(W * SC, H * SC, () => {});
  tex.anisotropy = 16;
  const mat = crispTex(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); // 스스로 빛나는 화면: 햇빛 반사 · 색 눌림 없이 그린 그대로 또렷하게 (전에는 해 방향에 따라 뿌옇게 떴어요)
  // 아날로그 게이지 (실제 계기처럼: 크롬 링 · 인쇄된 눈금 · 끝이 뾰족한 바늘 · 포인트 색 띠)
  function gauge(g, cx, cy, r, val, max, label, unit, color) {
    const A0 = Math.PI * 0.75, SW = Math.PI * 1.5, k = clamp(val / max, 0, 1);
    const rg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rg.addColorStop(0, '#e9edf0'); rg.addColorStop(0.4, '#7e868d'); rg.addColorStop(0.7, '#30353a'); rg.addColorStop(1, '#c5cacf');
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, r + 6, 0, Math.PI * 2); g.fill();
    const fg = g.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
    fg.addColorStop(0, '#1f2226'); fg.addColorStop(1, '#08090a');
    g.fillStyle = fg; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    // 포인트 색 띠 (지금 값까지 은은하게)
    g.strokeStyle = color; g.globalAlpha = 0.85; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r * 0.93, A0, A0 + SW * k); g.stroke(); g.globalAlpha = 1;
    // 눈금
    for (let i = 0; i <= 30; i++) {
      const a = A0 + (SW * i) / 30, big = i % 5 === 0;
      g.strokeStyle = big ? '#f1f1ec' : '#8d9298'; g.lineWidth = big ? 2.4 : 1.1;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86); g.lineTo(cx + Math.cos(a) * r * (big ? 0.74 : 0.8), cy + Math.sin(a) * r * (big ? 0.74 : 0.8)); g.stroke();
    }
    g.fillStyle = '#eeeeea'; g.font = '600 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const nl = max <= 10 ? max : 6; // 숫자는 딱 떨어지게 (0 40 80 … / 0 1 2 …)
    for (let i = 0; i <= nl; i++) { const a = A0 + (SW * i) / nl; g.fillText(String(Math.round((max * i) / nl)), cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6); }
    g.textBaseline = 'alphabetic';
    // 바늘
    const a = A0 + SW * k, c = Math.cos(a), sn = Math.sin(a), px = -sn, py = c, L1 = r * 0.84, L0 = r * 0.16, w = 4;
    g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(cx - c * L0 + px * w + 2, cy - sn * L0 + py * w + 3); g.lineTo(cx + c * L1 + 2, cy + sn * L1 + 3); g.lineTo(cx - c * L0 - px * w + 2, cy - sn * L0 - py * w + 3); g.fill();
    g.fillStyle = color; g.beginPath(); g.moveTo(cx - c * L0 + px * w, cy - sn * L0 + py * w); g.lineTo(cx + c * L1, cy + sn * L1); g.lineTo(cx - c * L0 - px * w, cy - sn * L0 - py * w); g.fill();
    g.fillStyle = '#16181b'; g.beginPath(); g.arc(cx, cy, r * 0.09, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#6a7178'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff'; g.font = '800 22px sans-serif'; g.fillText(label, cx, cy + r * 0.58);
    g.fillStyle = '#8f979e'; g.font = '600 10px sans-serif'; g.fillText(unit, cx, cy + r * 0.58 + 14);
  }
  // 디지털 클러스터 (슈퍼 에어로시티를 뺀 모든 차)
  function digital(g, s) {
    // 낮에는 밝은 화면 (전기차 실제 계기판처럼 흰 바탕) · 밤 · 전조등 켜면 어두운 화면
    const day = !isBus && s.hour >= 7 && s.hour < 18 && !s.lights;
    const C = day ? { bg0: '#f1f4f5', bg1: '#d8dfe3', bar: '#c5cfd5', tick: '#8a97a1', big: '#16202a', sub: '#5d6c78', gear: '#0f8f86', fuel: '#24313c', off: '#c3ccd2' }
      : { bg0: '#0b1420', bg1: '#03060a', bar: '#16212c', tick: '#5d6f80', big: '#fff', sub: '#7fa0b4', gear: acc, fuel: '#cfe', off: '#18222c' };
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, C.bg0); bg.addColorStop(1, C.bg1);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const max = isBus ? 100 : 240, v = clamp(s.kmh / max, 0, 1);
    // 가로 속도 막대
    g.fillStyle = C.bar; g.fillRect(40, 196, 432, 14);
    const gr = g.createLinearGradient(40, 0, 472, 0); gr.addColorStop(0, acc); gr.addColorStop(0.7, '#4aa3ff'); gr.addColorStop(1, '#ff4d3d');
    g.fillStyle = gr; g.fillRect(40, 196, 432 * v, 14);
    for (let i = 0; i <= 10; i++) { g.fillStyle = C.tick; g.fillRect(40 + 43.2 * i, 212, 2, 6); }
    g.textAlign = 'center';
    g.fillStyle = C.big; g.font = '800 96px sans-serif'; g.fillText(String(Math.round(s.kmh)), 256, 150);
    g.fillStyle = C.sub; g.font = '700 18px sans-serif'; g.fillText('km/h', 256, 176);
    // 왼쪽: 기어 · 오른쪽: 출력/연료
    g.textAlign = 'left'; g.fillStyle = C.gear; g.font = '900 54px sans-serif'; g.fillText(s.gear, 40, 120);
    g.fillStyle = C.sub; g.font = '700 15px sans-serif'; g.fillText(s.ev ? '출력 ' + Math.round(Math.max(0, s.power) * 100) + '%' : (s.rpm / 1000).toFixed(1) + 'k rpm', 40, 150);
    g.textAlign = 'right'; g.fillStyle = s.fuel < 15 ? '#ff4d3d' : C.fuel; g.font = '800 24px sans-serif'; g.fillText(Math.round(s.fuel) + '%', 472, 110);
    g.fillStyle = C.sub; g.font = '700 15px sans-serif'; g.fillText(s.ev ? '배터리' : '연료', 472, 132);
    g.fillStyle = C.bar; g.fillRect(392, 140, 80, 7); g.fillStyle = s.fuel < 15 ? '#ff4d3d' : acc; g.fillRect(392, 140, 0.8 * s.fuel, 7);
    g.textAlign = 'center';
    const icon = (x, y, on, col, txt) => { g.fillStyle = on ? col : C.off; g.font = '800 18px sans-serif'; g.fillText(txt, x, y); };
    icon(150, 36, s.blinkL, '#2ee06a', '◀'); icon(362, 36, s.blinkR, '#2ee06a', '▶');
    icon(226, 36, s.lights, '#4aa3ff', '◉'); icon(286, 36, s.park, '#ff4d3d', 'P');
    if (isBus) { icon(110, 240, s.doorF, '#ff9a1a', '앞문'); icon(170, 240, s.doorR, '#ff9a1a', '뒷문'); icon(402, 240, s.bell, '#ff4d3d', '정차'); }
  }
  // 📹 디지털 계기판: 깜빡이 쪽 절반에 후측방 카메라, 후진하면 서라운드 + 후방. (바늘식 · 얇은 띠 화면은 없음)
  const cam = analog || slim ? null : { L: [0.018, 0.045, 0.545, 0.955], R: [0.455, 0.045, 0.982, 0.955], rev: [[0.014, 0.035, 0.335, 0.83], [0.345, 0.035, 0.986, 0.83]] };
  function camDraw(g, s) { // 카메라가 떠 있을 때의 남은 자리: 속도 · 기어만 깔끔하게
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0c1622'); bg.addColorStop(1, '#04070b'); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (s.cam === 'rev') { g.fillStyle = '#ffb547'; g.font = '900 32px sans-serif'; g.fillText('R', 34, 246); g.fillStyle = '#fff'; g.font = '800 26px sans-serif'; g.textAlign = 'left'; g.fillText(Math.round(s.kmh) + ' km/h', 62, 244); g.textAlign = 'right'; g.fillStyle = '#9fb3c4'; g.font = '700 17px "Noto Sans KR", sans-serif'; g.fillText('주변을 직접 확인하세요', 500, 242); return; }
    const x = s.cam === 'L' ? 394 : 118;
    g.fillStyle = '#fff'; g.font = '800 92px sans-serif'; g.fillText(String(Math.round(s.kmh)), x, 136); g.fillStyle = '#8fa6b8'; g.font = '700 17px sans-serif'; g.fillText('km/h', x, 160);
    g.fillStyle = acc; g.font = '900 34px sans-serif'; g.fillText(s.gear, x - 52, 214); g.fillStyle = s.fuel < 15 ? '#ff4d3d' : '#cfe0ec'; g.font = '800 22px sans-serif'; g.fillText(Math.round(s.fuel) + '%', x + 46, 206); g.fillStyle = '#1b2834'; g.fillRect(x + 12, 214, 68, 5); g.fillStyle = s.fuel < 15 ? '#ff4d3d' : acc; g.fillRect(x + 12, 214, 0.68 * s.fuel, 5);
    g.font = '800 24px sans-serif'; g.fillStyle = s.blinkL ? '#2ee06a' : '#1c2832'; g.fillText('◀', x - 70, 42); g.fillStyle = s.blinkR ? '#2ee06a' : '#1c2832'; g.fillText('▶', x + 70, 42);
    if (s.limit) { g.strokeStyle = '#e53a2f'; g.lineWidth = 4; g.beginPath(); g.arc(x, 33, 17, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#fff'; g.font = '800 15px sans-serif'; g.fillText(String(s.limit), x, 38.5); }
  }
  return {
    mat, tex, cam, camCol: cam ? acc : null,
    draw(s) {
      const g = tex.userData.ctx;
      g.setTransform(SC, 0, 0, SC, 0, 0);
      if (s.sweep > 0) s = { ...s, kmh: s.sweep * 240, rpm: s.sweep * 7000 };
      if (!isBus && !s.noTex && (slim || analog)) { const q = [Math.round(s.kmh * (analog ? 2 : 1)), s.gear, slim ? 0 : Math.round((s.rpm || 0) / 25), slim ? 0 : Math.round((s.power || 0) * 100), Math.round(s.fuel), s.limit, !!s.blinkL, !!s.blinkR, !!s.lights, !!s.park].join(); if (q === tex.userData.k) return; tex.userData.k = q; }
      if (slim) { drawCarSlim(g, s, acc); if (!s.noTex) tex.needsUpdate = true; return; }
      if (duo && !isBus) { // 이번 주행 시간 · 연비는 계기판이 스스로 세요 (연료는 공회전 + 밟은 만큼 + 속도만큼 쓴다고 어림)
        const now = performance.now() / 1000, dt = Math.min(0.25, Math.max(0, now - (trip.last || now))); trip.last = now; if (!trip.t0) trip.t0 = now; const pw = Math.max(0, s.power || 0), v = Math.abs(s.kmh || 0);
        if (!s.sweep) trip.use += dt / 3600 * (s.ev ? 0.5 + pw * 60 + v * 0.08 : 0.8 + pw * 14 + v * 0.03); const km = s.trip || 0; s = { ...s, tripT: now - trip.t0, eco: km > 0.05 && trip.use > 1e-6 ? Math.min(s.ev ? 9 : 30, km / trip.use) : 0 };
      }
      if (!analog) { if (!isBus && !s.noTex) { const q = [duo ? Math.round((s.trip || 0) * 10) + '|' + Math.round((s.eco || 0) * 10) + '|' + Math.round(s.cruise || 0) : 0, s.cam, Math.round(s.kmh), s.gear, Math.round((s.rpm || 0) / 60), Math.round((s.power || 0) * 100), Math.round(s.fuel), s.limit, Math.floor((s.hour || 0) * 60), !!s.blinkL, !!s.blinkR, !!s.lights, !!s.park].join(); if (q === tex.userData.k) return; tex.userData.k = q; } if (s.cam) camDraw(g, s); else if (duo && !isBus) drawCarDuo(g, s, acc, TR); else if (!isBus) drawCarNeo(g, s, acc, s.hour >= 7 && s.hour < 18 && !s.lights); else digital(g, s); if (!s.noTex) tex.needsUpdate = true; return; }
      if (!isBus) { drawCarNeedle(g, s, acc); if (!s.noTex) tex.needsUpdate = true; return; }
      { const hb = g.createLinearGradient(0, 0, 0, H); hb.addColorStop(0, '#0c0d0f'); hb.addColorStop(1, '#17191c'); g.fillStyle = hb; g.fillRect(0, 0, W, H); }
      gauge(g, 118, 128, 96, s.kmh, isBus ? 120 : 240, String(Math.round(s.kmh)), 'km/h', acc);
      if (s.ev) gauge(g, 394, 128, 96, Math.max(0, s.power) * 100, 100, Math.round(Math.max(0, s.power) * 100) + '%', '출력', acc);
      else gauge(g, 394, 128, 96, s.rpm / 1000, isBus ? 3 : 8, (s.rpm / 1000).toFixed(1), 'x1000 rpm', acc);
      g.textAlign = 'center';
      g.fillStyle = '#fff'; g.font = '900 44px sans-serif'; g.fillText(s.gear, 256, 110);
      g.font = '600 13px sans-serif'; g.fillStyle = '#8aa'; g.fillText((s.ev ? '배터리 ' : '연료 ') + Math.round(s.fuel) + '%', 256, 140);
      g.fillStyle = '#222'; g.fillRect(206, 148, 100, 8); g.fillStyle = s.fuel < 15 ? '#ff4d3d' : acc; g.fillRect(206, 148, s.fuel, 8);
      const icon = (x, y, on, col, txt) => { g.fillStyle = on ? col : '#1b1f22'; g.font = '800 16px sans-serif'; g.fillText(txt, x, y); };
      icon(214, 40, s.blinkL, '#2ee06a', '◀'); icon(298, 40, s.blinkR, '#2ee06a', '▶');
      icon(256, 40, s.lights, '#4aa3ff', '◉');
      icon(226, 196, s.park, '#ff4d3d', 'P');
      if (isBus) {
        icon(256, 196, s.doorF, '#ff9a1a', '앞문');
        icon(256, 222, s.doorR, '#ff9a1a', '뒷문');
        icon(300, 196, s.bell, '#ff4d3d', '정차');
      }
      if (!s.noTex) tex.needsUpdate = true;
    },
  };
}


// ===== 시내버스 아날로그 계기판 (속도 · RPM · 연료 · 수온 · 공기압 2개 · 경고등 · 가운데 LCD) =====
let _csMat = null;
function centerScreenMat() {
  if (_csMat) return _csMat;
  const tex = canvasTex(768, 432, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0e1a26'); bg.addColorStop(1, '#070d14'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // 지도 느낌: 도로 격자 + 경로
    g.save(); g.beginPath(); g.rect(0, 0, w * 0.68, h); g.clip();
    g.fillStyle = '#132433'; g.fillRect(0, 0, w * 0.68, h);
    g.strokeStyle = '#2a4458'; g.lineWidth = 10;
    for (let i = -2; i < 9; i++) { g.beginPath(); g.moveTo(i * 90, 0); g.lineTo(i * 90 + 160, h); g.stroke(); }
    for (let j = 0; j < 6; j++) { g.beginPath(); g.moveTo(0, j * 90 + 20); g.lineTo(w * 0.68, j * 90 - 40); g.stroke(); }
    g.strokeStyle = '#36d1c4'; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(250, h - 20); g.lineTo(300, 260); g.lineTo(420, 190); g.lineTo(470, 40); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(250, h - 70); g.lineTo(272, h - 22); g.lineTo(228, h - 22); g.closePath(); g.fill();
    g.restore();
    // 오른쪽: 음악 · 공조
    g.fillStyle = '#9fb3c4'; g.font = '700 26px sans-serif'; g.fillText('🎵 FM 95.1', w * 0.71, 60);
    g.fillStyle = '#dfeaf2'; g.font = '800 34px sans-serif'; g.fillText('빛고을 라디오', w * 0.71, 104);
    g.fillStyle = '#36d1c4'; g.fillRect(w * 0.71, 130, 160, 8); g.fillStyle = '#24323d'; g.fillRect(w * 0.71 + 160, 130, 60, 8);
    g.fillStyle = '#9fb3c4'; g.font = '700 26px sans-serif'; g.fillText('❄️ AUTO  22.0°C', w * 0.71, 210);
    g.fillText('🌀 ▮▮▮▯▯', w * 0.71, 256);
    g.fillStyle = '#5f7686'; g.font = '700 22px sans-serif'; g.fillText('HOME   NAV   MEDIA', w * 0.71, h - 30);
  });
  _csMat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.3 });
  return _csMat;
}

// 계기판 모양: analog(검은 판 · 크롬 테) · classic(흰 판 · 예전 버스) · night(남색 판 · 하늘색 눈금) · digital(바늘 없는 화면 · 색 막대) · evlcd(전기버스 화면)
export const BUS_CLUSTERS = [
  { id: 'neo', name: '오션 블루', d: '요즘 버스 액정 · 하늘색 빛' },
  { id: 'analog', name: '아날로그 (검은 판)', d: '요즘 저상버스 기본' },
  { id: 'classic', name: '클래식 (흰 판)', d: '예전 시내버스 느낌 · 초록 액정' },
  { id: 'night', name: '나이트 블루', d: '남색 판 · 하늘색 눈금' },
  { id: 'digital', name: '디지털 화면', d: '바늘 없이 색 막대 · 큰 숫자' },
  { id: 'evlcd', name: '전기버스 풀 LCD', d: '배터리 · 출력 막대 · 민트색' },
  { id: 'amber', name: '앰버 조명', d: '주황 불빛 · 예전 고속버스' },
  { id: 'sport', name: '레드 스포츠', d: '빨간 테 · 흰 눈금' },
  { id: 'pearl', name: '펄 화이트 디지털', d: '흰 화면 · 남색 막대' },
  { id: 'neon', name: '네온 퍼플', d: '보라 · 분홍 빛' },
  { id: 'forest', name: '포레스트', d: '초록 판 · 금색 눈금' },
  { id: 'carbon', name: '카본', d: '카본 무늬 · 은색 테' },
];
// 계기판 세부 설정 (버스 만들기 · 운전 중 📟): 색은 직접 고를 수 있어요
export const CL_OPTS = {
  // 🧩 계기판 만들기: 배치 · 눈금 모양 · 바늘 · 눈금 표시를 따로따로 골라 조립해요 (색만 다른 게 아니라 생김새가 달라짐)
  layout: [['neo', '새 액정 · 두 고리', '속도 · 기어 크게'], ['wing', '새 액정 · 날개', '양옆이 차올라요'], ['lane', '새 액정 · 앞길', '차선이 흘러와요'], ['mini', '새 액정 · 간단히', '속도만 아주 크게'], ['twin', '둥근 두 개', '속도계 · 회전계'], ['center', '가운데 큰 화면', '양옆 작은 계기'], ['big', '큰 속도계 하나', '가운데 크게'], ['screen', '통 화면', '큰 숫자 · 막대'], ['free', '내 마음대로', '끌어서 놓기'], ['strip', '옛날 띠 속도계', '가로로 긴 눈금']],
  sweep: [['round', '둥근 눈금'], ['half', '반달 눈금'], ['fan', '부채꼴 눈금']],
  needle: [['point', '뾰족 바늘'], ['thin', '가는 바늘'], ['wide', '굵은 바늘'], ['tri', '세모 표시']],
  ticks: [['line', '선 눈금'], ['dot', '점 눈금'], ['block', '굵은 눈금'], ['fine', '촘촘한 눈금']],
  mode: [['needle', '바늘'], ['bar', '빛 막대']],
  max: [[80, '80km/h'], [100, '100km/h'], [120, '120km/h'], [140, '140km/h'], [160, '160km/h'], [200, '200km/h']],
  font: [['norm', '기본 글씨'], ['bold', '굵은 글씨'], ['mono', '디지털 글씨']],
  lcd: [['', '테마 색'], ['white', '흰 화면'], ['green', '초록 액정'], ['amber', '주황 액정'], ['blue', '파란 화면'], ['red', '빨강 화면']],
  big: [[0, '숫자 안 보임'], [1, '큰 숫자 보임']],
  air: [[1, '공기압계 있음'], [0, '공기압계 없음']],
  glow: [[0, '빛 번짐 없음'], [1, '살짝'], [2, '강하게']],
};
// 달리는 중에 계기판만 바꾸기 (버스 전체를 다시 만들지 않고)
export function swapBusCluster(obj, cfg = {}) {
  if (!obj || !obj.dashMesh || !obj.spec) return false;
  const d = makeBusCluster(!!obj.spec.ev, cfg);
  const old = obj.dash; obj.dashMesh.material = d.mat; obj.dash = d;
  try { if (old && old.tex) old.tex.dispose(); if (old && old.mat) old.mat.dispose(); } catch (e) { /* 무시 */ }
  return true;
}
const CL_THEME = {
  analog: { rim: ['#e8ecef', '#8d959c', '#3d4349', '#c9ced2'], face: ['#1c1e21', '#101113', '#060607'], tick: '#f2f2ee', num: '#f4f4f0', lab: '#d8dbde', sub: '#9aa1a7', house: ['#0d0e10', '#1d1f22', '#141517'], lcdB: '#050607', lcdF: '#ffffff', lcdM: '#8b9298', needle: '#ff5a1a' },
  classic: { rim: ['#3a3a3a', '#1c1c1c', '#111111', '#2c2c2c'], face: ['#f6f4ec', '#ebe7da', '#d9d4c4'], tick: '#141414', num: '#141414', lab: '#3a3a3a', sub: '#555555', house: ['#3d3a35', '#4a463f', '#3a3631'], lcdB: '#9fb48a', lcdF: '#10200a', lcdM: '#3c5030', needle: '#d8261c' },
  night: { rim: ['#9fb6cc', '#4d6175', '#22303d', '#8aa2b8'], face: ['#13243a', '#0c1828', '#060d18'], tick: '#7fdcff', num: '#e9f6ff', lab: '#9fd8ff', sub: '#7fa8c8', house: ['#070c14', '#0e1724', '#0a111b'], lcdB: '#04101c', lcdF: '#bff0ff', lcdM: '#5f8fb0', needle: '#ffffff' },
  digital: { rim: ['#2a2f36', '#1a1e23', '#14171b', '#262b31'], face: ['#0b0f14', '#070a0e', '#040608'], tick: '#3a4652', num: '#9fb0c0', lab: '#7f909f', sub: '#6f7f8d', house: ['#05070a', '#0b0e12', '#07090c'], lcdB: '#03060a', lcdF: '#e8f4ff', lcdM: '#6d8091', needle: '#36d1ff', digital: true },
  amber: { rim: ['#5a4a30', '#2a2218', '#15110b', '#4a3c26'], face: ['#120d06', '#0b0804', '#050302'], tick: '#ffb03a', num: '#ffc25a', lab: '#e8a040', sub: '#b88030', house: ['#0a0805', '#15100a', '#0e0b07'], lcdB: '#140c02', lcdF: '#ffbf4a', lcdM: '#8a6020', needle: '#ff7a1a' },
  sport: { rim: ['#ff6a5a', '#c8231a', '#6a0c08', '#ff8a7a'], face: ['#141414', '#0c0c0c', '#050505'], tick: '#ffffff', num: '#ffffff', lab: '#ff5a4a', sub: '#c0c0c0', house: ['#0a0a0a', '#181818', '#101010'], lcdB: '#060606', lcdF: '#ffffff', lcdM: '#ff5a4a', needle: '#ff2a1a' },
  pearl: { rim: ['#ffffff', '#d8dde2', '#aab2ba', '#f2f4f6'], face: ['#f4f6f8', '#e6eaee', '#d4dae0'], tick: '#2a3a5a', num: '#1d2a44', lab: '#3a4a6a', sub: '#5a6a8a', house: ['#cfd5db', '#e2e6ea', '#d6dbe0'], lcdB: '#eef2f6', lcdF: '#1d2a44', lcdM: '#7a8aa6', needle: '#2a63d4', digital: true },
  neon: { rim: ['#c08aff', '#6a2ad0', '#2a0a5a', '#ff6ad0'], face: ['#120624', '#0a0318', '#05010c'], tick: '#ff6ad0', num: '#f0d8ff', lab: '#c08aff', sub: '#9a6ad0', house: ['#07020e', '#10061c', '#0a0414'], lcdB: '#0a0216', lcdF: '#ffd0f4', lcdM: '#9a5ad0', needle: '#ff3ac8' },
  forest: { rim: ['#d8c080', '#8a7038', '#3a2e14', '#c8b070'], face: ['#0f2a1c', '#0a1e14', '#05100a'], tick: '#e8d08a', num: '#f4e4b0', lab: '#c8b070', sub: '#9a8a5a', house: ['#06100a', '#0c1a12', '#08140d'], lcdB: '#04100a', lcdF: '#e8f4d0', lcdM: '#7a9a6a', needle: '#ffb43a' },
  carbon: { rim: ['#f0f2f4', '#9aa2aa', '#4a5058', '#d8dce0'], face: ['#202326', '#16181a', '#0c0d0e'], tick: '#e8eaec', num: '#ffffff', lab: '#b8bec4', sub: '#8a9096', house: ['#111214', '#1c1e21', '#151719'], lcdB: '#060708', lcdF: '#e8f0f8', lcdM: '#7a848e', needle: '#ffd23a', carbon: true },
  evlcd: { rim: ['#1e3a38', '#11221f', '#0b1614', '#1a3330'], face: ['#081615', '#050f0e', '#030807'], tick: '#2c4d4a', num: '#8fd8cc', lab: '#6fc4b6', sub: '#5aa497', house: ['#030807', '#071211', '#050c0b'], lcdB: '#020706', lcdF: '#dcfff8', lcdM: '#5c9a90', needle: '#2ee0b8', digital: true },
};
// 배치마다 계기 자리: [가운데 x, y, 반지름] · 가운데 화면 [왼쪽 위 x, y, 배율] · 방향등 · 상향등 자리 (그림 크기 1024 × 400)
export const CLU_LAY = {
  twin: { sp: [196, 208, 170], rp: [828, 208, 170], a1: [452, 78, 50], a2: [572, 78, 50], lcd: [392, 148, 1], lt: [[398, 18], [626, 18], [512, 18]] },
  center: { sp: [166, 216, 138], rp: [858, 216, 138], a1: [306, 58, 32], a2: [718, 58, 32], lcd: [362, 70, 1.25], lt: [[420, 20], [604, 20], [512, 20]] },
  big: { sp: [512, 190, 156], rp: [160, 226, 126], a1: [0, 0, 0], a2: [0, 0, 0], lcd: [762, 116, 0.92], lt: [[330, 22], [694, 22], [872, 60]] },
  screen: { sp: [0, 0, 0], rp: [0, 0, 0], a1: [0, 0, 0], a2: [0, 0, 0], lcd: [414, 112, 1], lt: [[40, 18], [984, 18], [512, 18]] },
  strip: { sp: [0, 0, 0], rp: [170, 256, 84], a1: [0, 0, 0], a2: [0, 0, 0], lcd: [404, 164, 0.9], lt: [[40, 18], [984, 18], [512, 18]] },
};
// 아무것도 안 골랐으면 새 액정(neo), 예전에 색 · 바늘만 골라 둔 계기판은 예전 모양 그대로
export const cluLay = (c) => (c && c.layout) || (c && ['style', 'sweep', 'needle', 'ticks', 'mode', 'pos'].some((k) => c[k]) ? 'twin' : 'neo');
export function makeBusCluster(ev, cfg = {}) {
  const NK = NEO.includes(cluLay(cfg)) ? cluLay(cfg) : null;
  const TH = { ...(CL_THEME[cfg.style] || CL_THEME.analog) }; if (cfg.accent) TH.needle = cfg.accent;
  { // 세부 설정 덮어쓰기
    const sh = (h, k) => { const c = parseInt(h.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [f(c >> 16), f((c >> 8) & 255), f(c & 255)].map((v) => v.toString(16).padStart(2, '0')).join(''); };
    if (cfg.face) TH.face = [cfg.face, sh(cfg.face, 0.72), sh(cfg.face, 0.45)];
    if (cfg.rim) TH.rim = [sh(cfg.rim, 1.6), cfg.rim, sh(cfg.rim, 0.4), sh(cfg.rim, 1.3)];
    if (cfg.tick) { TH.tick = cfg.tick; TH.num = cfg.tick; TH.lab = sh(cfg.tick, 0.85); }
    if (cfg.house) TH.house = [sh(cfg.house, 0.7), cfg.house, sh(cfg.house, 0.85)];
    const LCD = { white: ['#f2f4f6', '#14181c', '#6a737c'], green: ['#9fb48a', '#10200a', '#3c5030'], amber: ['#1a1002', '#ffb84a', '#8a6020'], blue: ['#0a1a3a', '#bfe0ff', '#5a7aa8'], red: ['#1a0404', '#ff7a6a', '#8a3a30'] }[cfg.lcd];
    if (LCD) { TH.lcdB = LCD[0]; TH.lcdF = LCD[1]; TH.lcdM = LCD[2]; }
    if (cfg.mode === 'bar') TH.digital = true; else if (cfg.mode === 'needle') TH.digital = false;
    TH.big = cfg.big != null ? !!+cfg.big : !!TH.digital;
    TH.air = cfg.air == null ? true : !!+cfg.air;
    TH.glow = cfg.glow == null ? (TH.digital ? 1 : 0) : +cfg.glow;
    TH.font = cfg.font === 'mono' ? '"Courier New", "DejaVu Sans Mono", monospace' : '"Noto Sans KR", sans-serif';
    TH.fw = cfg.font === 'bold' ? 900 : cfg.font === 'mono' ? 800 : 0;
  }
  // 🧩 배치: 게이지 · 가운데 화면 · 방향등 자리 (twin = 예전 그대로)
  const LAYN = ['twin', 'center', 'big', 'screen', 'strip', 'free'].includes(cfg.layout) ? cfg.layout : 'twin';
  const FLAT = LAYN === 'screen' || LAYN === 'strip'; // 둥근 큰 게이지 없이 통 화면
  let LAY = CLU_LAY[LAYN] || CLU_LAY.twin;
  if (LAYN === 'free') { // 🖐️ 내 마음대로: 계기마다 자리 · 크기를 직접 정함 (크기 0 = 숨김)
    const P0 = cfg.pos || {}, ok = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(+v));
    LAY = { lt: [[40, 18], [984, 18], [512, 18]] };
    for (const k of ['sp', 'rp', 'a1', 'a2', 'lcd']) LAY[k] = ok(P0[k], 3) ? P0[k].map(Number) : CLU_LAY.twin[k];
    TH.air = LAY.a1[2] > 8 || LAY.a2[2] > 8;
  }
  if (LAYN === 'big') TH.air = false; // 큰 속도계 하나: 공기압은 가운데 화면에 숫자로
  if (cfg.lcdbg) TH.lcdB = cfg.lcdbg;
  if (cfg.lcdfg) { TH.lcdF = cfg.lcdfg; }
  if (cfg.big == null && (cfg.sweep === 'half' || cfg.sweep === 'fan')) TH.big = true; // 반달 · 부채꼴은 아래가 비니까 큰 숫자
  // 뉴 슈퍼 에어로시티 저상 실제 계기판처럼: 검은 문자판 · 흰 눈금 · 주황 바늘 (빛나는 화면이 아니라 인쇄된 아날로그 게이지)
  // 왼쪽 큰 속도계(+연료 작은 게이지) · 오른쪽 큰 회전계(+수온 작은 게이지) · 가운데 위 공기압 게이지 2개 · 가운데 작은 LCD (D1~D6) · 아래 경고등 줄
  const W = 1024, H = 400, SC = globalThis.__rkLite ? 1.25 : 2; // 태블릿은 1280×500 (3D 계기판을 자주 다시 그려도 가볍게)
  const tex = canvasTex(W * SC, H * SC, () => {});
  tex.anisotropy = 16;
  const mat = crispTex(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); // 스스로 빛나는 화면: 햇빛 반사 · 색 눌림 없이 그린 그대로 또렷하게 (전에는 해 방향에 따라 뿌옇게 떴어요)
  const st = { odo: 48213.4, trip: 0, air1: 9.2, air2: 9.0, temp: 40, last: performance.now(), t0: performance.now(), used: 0, page: 0, pageT: 0, spdN: 0, rpmN: 0, a1N: 9, a2N: 9, fN: 80, tN: 40 };
  const T = (t) => (globalThis.HP_I18N ? HP_I18N.tr(t) : t);
  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  // 문자판 바탕은 한 번만 그려 두고 (눈금 · 숫자), 매번 바늘만 그려요
  const face = document.createElement('canvas'); face.width = W * SC; face.height = H * SC;
  const L = LAY;
  const SW = cfg.sweep === 'half' ? [Math.PI, Math.PI] : cfg.sweep === 'fan' ? [Math.PI * 1.11, Math.PI * 0.78] : [Math.PI * 0.75, Math.PI * 1.5]; // 큰 게이지 눈금이 도는 범위
  const SPD = { a0: SW[0], sw: SW[1], min: 0, max: +cfg.max || 120 };
  const RPM = ev ? { a0: SW[0], sw: SW[1], min: -40, max: 100 } : { a0: SW[0], sw: SW[1], min: 0, max: 30 };
  const SUB = { a0: Math.PI * 1.25, sw: Math.PI * 0.5 }; // 큰 게이지 아래 빈 곳의 작은 부채꼴 (연료 · 수온): 왼쪽 E/C → 오른쪽 F/H
  const AIR = { a0: Math.PI * 0.8, sw: Math.PI * 1.4, min: 0, max: 10 };
  const angOf = (D, v) => D.a0 + D.sw * clamp((v - D.min) / (D.max - D.min), -0.02, 1.02);
  const a0Of = (r) => (r > 100 ? Math.PI * 0.75 : r > 55 ? Math.PI * 1.25 : Math.PI * 0.8);
  function ring(g, cx, cy, r) {
    // 크롬 테두리 + 깊이감 있는 검은 문자판
    const rg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rg.addColorStop(0, TH.rim[0]); rg.addColorStop(0.35, TH.rim[1]); rg.addColorStop(0.65, TH.rim[2]); rg.addColorStop(1, TH.rim[3]);
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, r + 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0a0b0c'; g.beginPath(); g.arc(cx, cy, r + 2, 0, Math.PI * 2); g.fill();
    const fg = g.createRadialGradient(cx, cy - r * 0.25, r * 0.05, cx, cy, r);
    fg.addColorStop(0, TH.face[0]); fg.addColorStop(0.85, TH.face[1]); fg.addColorStop(1, TH.face[2]);
    g.fillStyle = fg; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  }
  function ticks(g, cx, cy, r, D, major, minor, fmt, numR = 0.7, fs = 0.14, red) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (red) { g.strokeStyle = '#c8281e'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(cx, cy, r * 0.9, angOf(D, red[0]), angOf(D, red[1])); g.stroke(); }
    const n = Math.round((D.max - D.min) / minor);
    for (let i = 0; i <= n; i++) {
      const v = D.min + i * minor, a = angOf(D, v), big = Math.abs(((v - D.min) / major) - Math.round((v - D.min) / major)) < 1e-6;
      const mid = !big && Math.abs(((v - D.min) / (major / 2)) - Math.round((v - D.min) / (major / 2))) < 1e-6;
      const tk = cfg.ticks || 'line';
      if (tk === 'dot') { // 점 눈금
        g.fillStyle = TH.tick; g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92, r * (big ? 0.034 : mid ? 0.019 : 0.011), 0, Math.PI * 2); g.fill();
      } else {
        const lw = tk === 'block' ? (big ? 0.075 : mid ? 0.03 : 0) : tk === 'fine' ? (big ? 0.016 : 0.008) : big ? 0.028 : mid ? 0.016 : 0.01;
        const r1 = r * 0.96, r2 = r * (tk === 'block' ? (big ? 0.85 : 0.9) : tk === 'fine' ? (big ? 0.78 : mid ? 0.84 : 0.88) : big ? 0.82 : mid ? 0.87 : 0.9);
        if (lw) { g.strokeStyle = TH.tick; g.lineWidth = r * lw; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); }
      }
      if (big && fmt !== null) { g.fillStyle = TH.num; g.font = `600 ${Math.round(r * fs)}px "Noto Sans KR", sans-serif`; g.fillText(fmt ? fmt(v) : String(v), cx + Math.cos(a) * r * numR, cy + Math.sin(a) * r * numR); }
    }
  }
  function txt(g, t, x, y, size, col = '#c9cdd0', w = 600) { g.fillStyle = col; g.font = `${TH.fw || w} ${size}px ${TH.font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  function drawFace() {
    const g = face.getContext('2d'); g.setTransform(SC, 0, 0, SC, 0, 0);
    // 계기판 하우징 (검은 무광 플라스틱 + 위쪽 차양 그림자)
    const hb = g.createLinearGradient(0, 0, 0, H); hb.addColorStop(0, TH.house[0]); hb.addColorStop(0.12, TH.house[1]); hb.addColorStop(1, TH.house[2]);
    g.fillStyle = hb; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.025)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    if (TH.carbon) { for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.12)'; g.fillRect(x, y, 8, 8); } }
    if (FLAT) faceFlat(g); else {
    // ── 속도계
    let [cx, cy, r] = L.sp;
    if (r > 8) {
    ring(g, cx, cy, r);
    ticks(g, cx, cy, r, SPD, SPD.max > 150 ? 40 : 20, SPD.max > 150 ? 10 : 5, null, 0.68, 0.15);
    ticks(g, cx, cy, r, SPD, SPD.max > 150 ? 40 : 20, SPD.max > 150 ? 40 : 20, undefined, 0.68, 0.15);
    txt(g, 'km/h', cx, cy - r * 0.38, r * 0.09, TH.lab);
    // 연료 작은 게이지 (아래)
    const SF = { ...SUB, min: 0, max: 1 };
    ticks(g, cx, cy + r * 0.8, r * 0.34, SF, 0.5, 0.25, (v) => (v === 0 ? 'E' : v === 1 ? 'F' : ''), 0.66, 0.28, [0, 0.12]);
    txt(g, ev ? '배터리' : '연료', cx, cy + r * 0.93, r * 0.065, TH.sub);
    }
    // ── 회전계 / 전기버스 출력계
    [cx, cy, r] = L.rp;
    if (r > 8) {
    ring(g, cx, cy, r);
    if (ev) { ticks(g, cx, cy, r, RPM, 20, 5, (v) => String(Math.abs(v)), 0.68, 0.15); g.strokeStyle = '#2aa84f'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(cx, cy, r * 0.9, angOf(RPM, -40), angOf(RPM, 0)); g.stroke(); txt(g, 'CHARGE   POWER %', cx, cy - r * 0.38, r * 0.07, TH.lab); }
    else { ticks(g, cx, cy, r, RPM, 5, 1, undefined, 0.68, 0.15, [24, 30]); txt(g, 'r/min x100', cx, cy - r * 0.38, r * 0.08, TH.lab); }
    const ST = { ...SUB, min: 0, max: 1 };
    ticks(g, cx, cy + r * 0.8, r * 0.34, ST, 0.5, 0.25, (v) => (v === 0 ? 'C' : v === 1 ? 'H' : ''), 0.66, 0.28, [0.85, 1]);
    txt(g, '수온', cx, cy + r * 0.93, r * 0.065, TH.sub);
    }
    // ── 공기압 게이지 2개 (브레이크 공기 탱크 1·2)
    for (const [k, lab] of TH.air ? [['a1', 'AIR 1'], ['a2', 'AIR 2']] : []) {
      const [x, y, rr2] = L[k]; if (rr2 <= 8) continue; ring(g, x, y, rr2);
      ticks(g, x, y, rr2, AIR, 5, 1, undefined, 0.62, 0.24, [0, 5.5]);
      txt(g, lab, x, y + rr2 * 0.42, rr2 * 0.18, TH.lab); txt(g, 'bar', x, y - rr2 * 0.36, rr2 * 0.15, TH.sub);
    }
    }
    // 가운데 LCD 테두리 (작은 흑백 TFT)
    if (L.lcd[2] > 0.05) {
    g.save(); g.translate(L.lcd[0] - 392 * L.lcd[2], L.lcd[1] - 148 * L.lcd[2]); g.scale(L.lcd[2], L.lcd[2]);
    g.fillStyle = '#3a3f44'; rr(g, 386, 142, 252, 214, 12); g.fill();
    g.fillStyle = TH.lcdB; rr(g, 392, 148, 240, 202, 8); g.fill();
    g.restore();
    }
    // ✏️ 내가 쓴 글씨 (버스 이름 · 회사 이름 등)
    if (cfg.label) txt(g, String(cfg.label).slice(0, 14), W / 2, H - 46, 17, TH.lab, 800);
  }
  // ── 통 화면 배치 (둥근 큰 게이지 없음): screen = 큰 숫자 + 막대, strip = 옛날 차의 가로 띠 속도계
  const FX = { x0: 70, x1: 954 };
  const bar = (g, x, y, w, h, f, col) => { g.fillStyle = 'rgba(128,128,128,.22)'; rr(g, x, y, w, h, h / 2); g.fill(); if (f > 0.005) { g.fillStyle = col; rr(g, x, y, Math.max(h, w * clamp(f, 0, 1)), h, h / 2); g.fill(); } };
  function faceFlat(g) {
    const pg = g.createLinearGradient(0, 40, 0, 360); pg.addColorStop(0, TH.face[0]); pg.addColorStop(1, TH.face[2]);
    g.fillStyle = TH.rim[1]; rr(g, 18, 38, 988, 322, 22); g.fill();
    g.fillStyle = pg; rr(g, 23, 43, 978, 312, 18); g.fill();
    if (LAYN === 'strip') {
      g.fillStyle = TH.rim[2]; rr(g, 46, 58, 932, 92, 10); g.fill();
      const sg = g.createLinearGradient(0, 62, 0, 146); sg.addColorStop(0, TH.face[1]); sg.addColorStop(0.5, TH.face[0]); sg.addColorStop(1, TH.face[1]);
      g.fillStyle = sg; rr(g, 50, 62, 924, 84, 7); g.fill();
      for (let v = 0; v <= SPD.max; v += 5) {
        const x = FX.x0 + (FX.x1 - FX.x0) * v / SPD.max, big = v % 20 === 0, mid = v % 10 === 0;
        g.strokeStyle = TH.tick; g.lineWidth = big ? 3 : mid ? 2 : 1; g.beginPath(); g.moveTo(x, 144); g.lineTo(x, big ? 118 : mid ? 126 : 133); g.stroke();
        if (big) txt(g, String(v), x, 96, 26, TH.num, 700);
      }
      const [cx, cy, r] = L.rp; ring(g, cx, cy, r);
      if (ev) ticks(g, cx, cy, r, RPM, 20, 10, (v) => String(Math.abs(v)), 0.64, 0.19); else ticks(g, cx, cy, r, RPM, 10, 2, undefined, 0.64, 0.2, [24, 30]);
      txt(g, ev ? 'POWER %' : 'x100 r/min', cx, cy + r * 0.5, r * 0.13, TH.lab);
    } else {
      txt(g, ev ? 'POWER' : 'r/min', 92, 68, 14, TH.lab, 700);
      for (let i = 0; i <= 10; i++) { const x = 139 + 820 * i / 10; g.strokeStyle = TH.tick; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 82); g.lineTo(x, 90); g.stroke(); }
      txt(g, 'km/h', 222, 266, 18, TH.lab, 700);
      for (let v = 0; v <= SPD.max; v += 20) txt(g, String(v), 62 + 320 * v / SPD.max, 328, 12, TH.sub);
    }
    const by = LAYN === 'strip' ? 186 : 126;
    txt(g, ev ? '배터리' : '연료', 716, by, 14, TH.lab, 700); txt(g, '수온', 716, by + 52, 14, TH.lab, 700);
    if (TH.air) { txt(g, 'AIR 1', 716, by + 104, 14, TH.lab, 700); txt(g, 'AIR 2', 716, by + 138, 14, TH.lab, 700); }
  }
  function drawFlat(g) {
    const by = LAYN === 'strip' ? 186 : 126, col = TH.needle;
    if (LAYN === 'strip') {
      const x = FX.x0 + (FX.x1 - FX.x0) * clamp(st.spdN / SPD.max, 0, 1.02);
      g.globalAlpha = 0.3; g.fillStyle = col; g.fillRect(FX.x0, 134, Math.max(0, x - FX.x0), 10); g.globalAlpha = 1; // 지나온 만큼 색 띠
      g.save(); if (TH.glow) { g.shadowColor = col; g.shadowBlur = TH.glow * 8; } g.fillStyle = col; g.fillRect(x - 2.5, 66, 5, 78); g.beginPath(); g.moveTo(x - 10, 62); g.lineTo(x + 10, 62); g.lineTo(x, 78); g.fill(); g.restore();
      const [cx, cy, r] = L.rp; needle(g, cx, cy, r, angOf(RPM, st.rpmN), 0.86, 0.06, col, RPM.a0);
    } else {
      const f = clamp(ev ? Math.abs(st.rpmN) / 100 : st.rpmN / 30, 0, 1), n = 40; // 회전 · 출력 막대 (조각 40개)
      for (let i = 0; i < n; i++) { const on = (i + 0.5) / n <= f, red = !ev && i >= n * 0.8; g.fillStyle = on ? (red ? '#ff3b30' : ev && st.rpmN < 0 ? '#2aa84f' : col) : 'rgba(128,128,128,.2)'; g.fillRect(139 + i * 20.5, 58, 16, 20); }
      g.save(); if (TH.glow) { g.shadowColor = col; g.shadowBlur = TH.glow * 10; } txt(g, String(Math.round(st.spdN)), 222, 176, 150, TH.num, 900); g.restore();
      bar(g, 62, 292, 320, 16, st.spdN / SPD.max, col);
    }
    bar(g, 762, by - 9, 208, 18, st.fN / 100, st.fN < 15 ? '#ffb000' : col); bar(g, 762, by + 43, 208, 18, (st.tN - 40) / 80, st.tN > 108 ? '#ff3b30' : '#5aa9e6');
    if (TH.air) { txt(g, st.a1N.toFixed(1) + ' bar', 866, by + 104, 20, st.a1N < 6.5 ? '#ff3b30' : TH.num, 800); txt(g, st.a2N.toFixed(1) + ' bar', 866, by + 138, 20, st.a2N < 6.5 ? '#ff3b30' : TH.num, 800); }
  }
  const neo = NK ? makeNeo(NK, ev, cfg, face, SC, +cfg.max || 120, T) : null; if (!neo) drawFace();
  function needle(g, cx, cy, r, a, len = 0.86, wid = 0.045, col = TH.needle, a0) {
    if (TH.digital) { // 디지털: 바늘 대신 빛나는 막대 (시작 각 → 지금 각)
      const D0 = a0 == null ? a0Of(r) : a0; g.save(); g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = r * (r > 100 ? 0.09 : 0.14); g.shadowColor = col; g.shadowBlur = 4 + TH.glow * 8; g.beginPath(); g.arc(cx, cy, r * 0.82, D0, Math.max(D0 + 0.001, a)); g.stroke(); g.restore(); return;
    }
    const ns = cfg.needle || 'point', c = Math.cos(a), s2 = Math.sin(a), px = -s2, py = c, L1 = r * len;
    if (ns === 'tri') { // 세모 표시: 바늘대 없이 테두리 쪽 세모가 눈금을 가리킴
      const ro = r * 0.98, ri = r * 0.72, hw = r * wid * 1.7;
      g.save(); g.fillStyle = col; if (TH.glow) { g.shadowColor = col; g.shadowBlur = TH.glow * 9; }
      g.beginPath(); g.moveTo(cx + c * ri, cy + s2 * ri); g.lineTo(cx + c * ro + px * hw, cy + s2 * ro + py * hw); g.lineTo(cx + c * ro - px * hw, cy + s2 * ro - py * hw); g.fill(); g.restore();
      return;
    }
    const L0 = r * (ns === 'thin' ? 0.3 : 0.18), w = r * wid * (ns === 'thin' ? 0.42 : ns === 'wide' ? 1.75 : 1), tipK = ns === 'wide' ? 0.6 : 0.18;
    // 그림자
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.beginPath(); g.moveTo(cx - c * L0 + px * w + 4, cy - s2 * L0 + py * w + 5); g.lineTo(cx + c * L1 + 4, cy + s2 * L1 + 5); g.lineTo(cx - c * L0 - px * w + 4, cy - s2 * L0 - py * w + 5); g.fill();
    // 바늘 (끝이 뾰족한 모양)
    g.fillStyle = col; if (TH.glow) { g.save(); g.shadowColor = col; g.shadowBlur = TH.glow * 9; }
    g.beginPath(); g.moveTo(cx - c * L0 + px * w, cy - s2 * L0 + py * w); g.lineTo(cx + c * L1 + px * w * tipK, cy + s2 * L1 + py * w * tipK); g.lineTo(cx + c * L1 - px * w * tipK, cy + s2 * L1 - py * w * tipK); g.lineTo(cx - c * L0 - px * w, cy - s2 * L0 - py * w); g.fill();
    if (ns === 'thin') { g.beginPath(); g.arc(cx - c * L0, cy - s2 * L0, w * 2.4, 0, Math.PI * 2); g.fill(); } // 가는 바늘: 뒤쪽 균형추
    if (TH.glow) g.restore();
    // 가운데 캡 (검정 + 크롬 점)
    const cg = g.createRadialGradient(cx - r * 0.03, cy - r * 0.03, 1, cx, cy, r * 0.1);
    cg.addColorStop(0, '#5a6066'); cg.addColorStop(1, '#0c0d0e');
    g.fillStyle = cg; g.beginPath(); g.arc(cx, cy, r * 0.1, 0, Math.PI * 2); g.fill();
  }
  // 경고등: 꺼지면 거의 안 보이는 어두운 인쇄 그림, 켜지면 그 색으로 불이 들어와요
  function lamp(g, x, y, on, col, sym) {
    g.fillStyle = '#0a0b0c'; rr(g, x - 22, y - 14, 44, 28, 5); g.fill();
    g.save(); if (on) { g.shadowColor = col; g.shadowBlur = 10; }
    g.fillStyle = on ? col : '#24272b'; g.font = `800 ${sym.length > 2 ? 12 : 17}px "Noto Sans KR", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T(sym), x, y + 1); g.restore();
  }
  // 📹 카메라 자리 (디지털 계기판만): 왼쪽 큰 계기 자리 · 오른쪽 큰 계기 자리. 바늘식은 없음
  const cam = NK ? { L: [0.014, 0.05, 0.352, 0.9], R: [0.648, 0.05, 0.986, 0.9], rev: [[0.014, 0.05, 0.262, 0.9], [0.272, 0.05, 0.986, 0.9]] } : TH.digital || FLAT ? { L: [0.014, 0.085, LAYN === 'big' ? 0.335 : 0.372, 0.905], R: [LAYN === 'big' ? 0.7 : 0.628, 0.085, 0.986, 0.905], rev: [[0.014, 0.085, 0.262, 0.905], [0.272, 0.085, 0.986, 0.905]] } : null;
  return {
    mat, tex, cam, camCol: NK ? neoAcc(cfg) : cam ? TH.needle : null, around: NK === 'lane', // (앞길 그림 계기판만 둘레 차를 받아요)
    draw(s) {
      const now = performance.now(), dt = Math.min(0.5, (now - st.last) / 1000); st.last = now;
      if (s.airReset) { st.air1 = 4.6; st.air2 = 4.4; }
      const kmh = Math.abs(s.kmh);
      st.odo += (kmh * dt) / 3600; st.trip += (kmh * dt) / 3600;
      st.used += dt * (0.4 + Math.max(0, s.power || 0) * 2.2) * (kmh > 1 || (s.rpm || 0) > 300 ? 1 : 0.3) / 3600 * 40;
      const use = (s.brake || 0) * 0.35 + (s.doorF || s.doorR ? 0.12 : 0);
      const charge = (s.rpm > 300 || ev) ? 1 : 0.2;
      st.air1 = clamp(st.air1 + (0.25 - use) * dt * charge, 5.5, 10); st.air2 = clamp(st.air2 + (0.23 - use * 0.9) * dt * charge, 5.5, 10);
      st.temp = Math.min(86 + Math.sin(now / 9000) * 2, st.temp + dt * 0.8);
      // 바늘은 실제 계기처럼 약간 늦게 따라가요
      const k = (sp) => Math.min(1, dt * sp);
      st.spdN += (kmh - st.spdN) * k(6);
      const rv = s.off ? (ev ? 0 : 0) : ev ? (s.power || 0) * 100 - (s.brake || 0) * 40 : (s.rpm || 0) / 100;
      st.rpmN += (rv - st.rpmN) * k(5);
      if (s.sweep > 0) { st.spdN = SPD.max * s.sweep; st.rpmN = (ev ? 100 : 30) * s.sweep; st.fN = 100 * s.sweep; st.tN = 40 + 80 * s.sweep; } // 시동: 바늘이 끝까지 한 번
      st.a1N += (st.air1 - st.a1N) * k(3); st.a2N += (st.air2 - st.a2N) * k(3);
      st.fN += ((s.fuel || 0) - st.fN) * k(1); st.tN += (st.temp - st.tN) * k(1);
      st.pageT += dt; if (st.pageT > 8) { st.pageT = 0; st.page = (st.page + 1) % (s.gap ? 4 : 3); }
      const page = s.doorF || s.doorR ? 1 : st.page;
      const g = tex.userData.ctx;
      if (!neo) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(face, 0, 0); g.setTransform(SC, 0, 0, SC, 0, 0); }
      if (neo) {
        // 바뀐 게 없으면 다시 안 그려요 (그림을 그래픽 장치로 보내는 일이 태블릿에서 꽤 무거움)
        const q = [s.off ? 1 : 0, s.off ? 0 : Math.round(st.spdN * 2), Math.round(st.rpmN * 3), Math.round(st.fN), Math.round(st.tN), Math.round(st.a1N * 10), Math.round(st.a2N * 10), st.trip.toFixed(1), NK === 'lane' ? Math.round(st.odo * 1000) : 0, NK === 'lane' && s.around ? s.around.reduce((h, v) => (h * 31 + Math.round(v * 2)) | 0, 7) + (s.lanes ? s.lanes.join('') : '') : 0, s.gear, s.stop, s.limit, s.cam, Math.floor((s.hour ?? 0) * 60), +!!s.blinkL + 2 * !!s.blinkR + 4 * !!s.lights + 8 * !!s.park + 16 * !!s.doorF + 32 * !!s.doorR + 64 * !!s.bell + 128 * !!s.kneel + 256 * !!s.ret + 512 * !!s.cruise + 1024 * ((s.brake || 0) > 0.15) + 2048 * !!s.belt].join('|');
        if (q === st.key && !s.noTex) return; st.key = q; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(face, 0, 0); g.setTransform(SC, 0, 0, SC, 0, 0);
        if (s.off) { g.fillStyle = '#030406'; g.fillRect(0, 0, W, H); } else neo(g, st, s); if (!s.noTex) tex.needsUpdate = true; return; }
      // ── 바늘
      if (FLAT) drawFlat(g); else {
      let [cx, cy, r] = L.sp;
      if (r > 8) {
      needle(g, cx, cy + r * 0.8, r * 0.34, SUB.a0 + SUB.sw * clamp(st.fN / 100, 0, 1), 0.85, 0.07, undefined, SUB.a0);
      needle(g, cx, cy, r, angOf(SPD, st.spdN), 0.86, 0.045, undefined, SPD.a0);
      }
      [cx, cy, r] = L.rp;
      if (r > 8) {
      needle(g, cx, cy + r * 0.8, r * 0.34, SUB.a0 + SUB.sw * clamp((st.tN - 40) / 80, 0, 1), 0.85, 0.07, undefined, SUB.a0);
      needle(g, cx, cy, r, angOf(RPM, st.rpmN), 0.86, 0.045, undefined, RPM.a0);
      }
      if (TH.air) { if (L.a1[2] > 8) needle(g, L.a1[0], L.a1[1], L.a1[2], angOf(AIR, st.a1N), 0.82, 0.07, '#ff3a2a', AIR.a0); if (L.a2[2] > 8) needle(g, L.a2[0], L.a2[1], L.a2[2], angOf(AIR, st.a2N), 0.82, 0.07, '#ff3a2a', AIR.a0); }
      if (TH.big && L.sp[2] > 8 && L.rp[2] > 8) { // 큰 숫자 (속도 · 출력/회전)
        const half = cfg.sweep === 'half' || cfg.sweep === 'fan', ny = half ? 0.25 : 0.05, nk = half ? 0.72 : 1; // 반달 · 부채꼴: 숫자를 바늘 축 아래 빈 곳에 (바늘 · 눈금 숫자와 안 겹치게)
        txt(g, String(Math.round(st.spdN)), L.sp[0], L.sp[1] + L.sp[2] * ny, Math.round(L.sp[2] * 0.46 * nk), TH.digital ? TH.lcdF : TH.num, 900);
        txt(g, ev ? Math.round(st.rpmN) + '%' : (st.rpmN / 10).toFixed(1), L.rp[0], L.rp[1] + L.rp[2] * ny, Math.round(L.rp[2] * 0.34 * nk), TH.digital ? TH.lcdF : TH.num, 900);
        if (ev) { const q = L.sp[2] / 170; g.fillStyle = '#1b2b29'; rr(g, L.sp[0] - 60 * q, L.sp[1] + 58 * q, 120 * q, 14 * q, 7 * q); g.fill(); g.fillStyle = TH.needle; rr(g, L.sp[0] - 60 * q, L.sp[1] + 58 * q, 120 * q * clamp(st.fN / 100, 0, 1), 14 * q, 7 * q); g.fill(); txt(g, `🔋 ${Math.round(st.fN)}%`, L.sp[0], L.sp[1] + 90 * q, 18 * q, TH.lab, 800); }
      }
      }
      // ── 가운데 LCD (흑백 TFT: 흰 글씨)
      const X0 = 392, Y0 = 148, LW = 240;
      if (s.off) { if (!s.noTex) tex.needsUpdate = true; return; } // 시동 꺼짐: 화면 · 경고등 꺼짐
      const gear = String(s.gear || 'N'), gl = gear[0];
      g.save(); g.translate(L.lcd[0] - 392 * L.lcd[2], L.lcd[1] - 148 * L.lcd[2]); g.scale(L.lcd[2], L.lcd[2]); // 가운데 화면: 배치마다 자리 · 크기가 달라요
      g.textBaseline = 'alphabetic';
      ['R', 'N', 'D'].forEach((kk, i) => { g.fillStyle = gl === kk ? TH.lcdF : TH.lcdM; g.font = '800 18px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.fillText(kk, X0 + 22 + i * 24, Y0 + 26); });
      g.fillStyle = gl === 'R' ? '#ff8a78' : TH.lcdF; g.font = '900 58px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.fillText(gear, X0 + LW / 2 + 6, Y0 + 72);
      g.textAlign = 'right'; g.fillStyle = s.limit && kmh > s.limit + 3 ? '#ffb4a8' : '#e8eaec'; g.font = '800 22px "Noto Sans KR", sans-serif'; g.fillText(String(Math.round(kmh)), X0 + LW - 14, Y0 + 26);
      g.fillStyle = '#8b9298'; g.font = '700 10px sans-serif'; g.fillText('km/h', X0 + LW - 14, Y0 + 38);
      g.textAlign = 'left'; g.fillStyle = '#8b9298'; g.font = '700 11px "Noto Sans KR", sans-serif'; g.fillText(s.ret ? `${T('리타더')} ${s.ret}` : s.retarder ? T('리타더') : ev ? 'EV' : /^\d$/.test(gear) ? 'MANUAL' : 'AUTO', X0 + 14, Y0 + 60);
      g.strokeStyle = '#2a2f33'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X0 + 10, Y0 + 86); g.lineTo(X0 + LW - 10, Y0 + 86); g.stroke();
      const lx = X0 + 14, rx = X0 + LW - 14;
      const row = (y, a, b, col = TH.lcdF) => { g.textAlign = 'left'; g.fillStyle = TH.lcdM; g.font = '700 13px "Noto Sans KR", sans-serif'; g.fillText(T(a), lx, y); g.textAlign = 'right'; g.fillStyle = col; g.font = '800 15px "Noto Sans KR", sans-serif'; g.fillText(b, rx, y); };
      const mins = Math.floor((now - st.t0) / 60000);
      if (page === 0) {
        row(Y0 + 108, 'ODO', `${st.odo.toFixed(1)} km`); row(Y0 + 130, 'TRIP', `${st.trip.toFixed(1)} km`);
        row(Y0 + 152, ev ? '평균 전비' : '평균 연비', st.trip > 0.05 ? (ev ? `${(st.trip / Math.max(0.1, st.used)).toFixed(2)} km/kWh` : `${(st.used / Math.max(0.05, st.trip) * 100).toFixed(1)} L/100`) : '--');
        row(Y0 + 174, '운행', `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`);
      } else if (page === 1) {
        g.textAlign = 'center'; g.fillStyle = '#eef0f2'; g.font = '800 14px "Noto Sans KR", sans-serif'; g.fillText(T('문 열림'), X0 + LW / 2, Y0 + 106);
        g.fillStyle = '#2b3036'; rr(g, X0 + 45, Y0 + 116, 150, 30, 6); g.fill();
        g.fillStyle = s.doorF ? '#ffffff' : '#4a5056'; g.fillRect(X0 + 165, Y0 + 141, 22, 7); g.fillStyle = s.doorR ? '#ffffff' : '#4a5056'; g.fillRect(X0 + 100, Y0 + 141, 26, 7);
        const stop = s.stop ? T(s.stop) : '';
        g.fillStyle = '#e8eaec'; g.font = '800 14px "Noto Sans KR", sans-serif'; g.fillText(stop.length > 13 ? stop.slice(0, 12) + '…' : stop, X0 + LW / 2, Y0 + 172);
        if (s.bell) { g.fillStyle = '#ffffff'; g.fillText('🔔 ' + T('정차'), X0 + LW / 2, Y0 + 192); }
      } else if (page === 3 && s.gap) {
        const G2 = s.gap;
        row(Y0 + 108, '앞차', `${Math.round(G2.front.min)}분 · ${G2.front.stops}정류장`); row(Y0 + 130, '뒷차', `${Math.round(G2.rear.min)}분 · ${G2.rear.stops}정류장`);
        row(Y0 + 152, '앞 차량', G2.near === null ? '--' : `${Math.round(G2.near)} m`); row(Y0 + 174, '뒤 차량', G2.back === null ? '--' : `${Math.round(G2.back)} m`);
      } else {
        const h = s.hour ?? new Date().getHours() + new Date().getMinutes() / 60, hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60);
        row(Y0 + 108, '시각', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`); row(Y0 + 130, '외기', `${Math.round(s.outTemp ?? 18)}°C`);
        row(Y0 + 152, '공기압', `${st.air1.toFixed(1)} / ${st.air2.toFixed(1)}`); row(Y0 + 174, '제한', s.limit ? `${s.limit} km/h` : '--');
      }
      g.restore();
      // ── 경고등 (두 게이지 사이 위 · 아래 줄)
      lamp(g, L.lt[0][0], L.lt[0][1], s.blinkL, '#33d65c', '◀'); lamp(g, L.lt[1][0], L.lt[1][1], s.blinkR, '#33d65c', '▶');
      lamp(g, L.lt[2][0], L.lt[2][1], s.lights, '#3d8bff', '≣D');
      lamp(g, 360, 380, s.park, '#ff3b30', '(P)'); lamp(g, 410, 380, st.air1 < 6.5 || st.air2 < 6.5, '#ff3b30', 'AIR');
      lamp(g, 460, 380, s.doorF || s.doorR, '#ffb000', '문'); lamp(g, 510, 380, s.bell, '#ff3b30', '정차');
      lamp(g, 560, 380, s.fuel < 15, '#ffb000', '연료'); lamp(g, 610, 380, !!s.kneel, '#ffb000', '닐링'); lamp(g, 660, 380, !!s.cruise, '#33d65c', '정속');
      lamp(g, 40, 380, s.kmh > 2 && !s.belt, '#ff3b30', '벨트'); lamp(g, 984, 380, !!s.ret || ((s.brake || 0) > 0.15 && kmh > 8), '#33d65c', 'RET');
      // 유리 반사 (살짝)
      const gl2 = g.createLinearGradient(0, 0, W * 0.6, H); gl2.addColorStop(0, 'rgba(255,255,255,.07)'); gl2.addColorStop(0.5, 'rgba(255,255,255,0)'); gl2.addColorStop(1, 'rgba(255,255,255,.02)');
      g.fillStyle = gl2; g.fillRect(0, 0, W, H);
      if (!s.noTex) tex.needsUpdate = true;
    },
  };
}

// ===== 바퀴 =====
const WHEEL_STYLE = {
  std: { n: 5, rim: 0xaeb4bb, w: 0.06 },
  sport: { n: 10, rim: 0xcfd3d8, w: 0.035 },
  aero: { n: 0, rim: 0xd5d9de, w: 0 },
  black: { n: 7, rim: 0x2a2c30, w: 0.05 },
  bus: { n: 0, rim: 0xeef0f2, w: 0.035 },
};
function makeWheel(r, w, style, lod) {
  const spin = new THREE.Group();
  const M = new Merger();
  const st = WHEEL_STYLE[style] || WHEEL_STYLE.std;
  M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r, w, r), 0x151515);
  M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.66, w + 0.012, r * 0.66), style === 'aero' ? 0xe2e5e8 : 0x2a2c30);
  if (!lod) {
    for (let i = 0; i < st.n; i++) {
      const a = (i / st.n) * Math.PI * 2;
      M.add(GEO.box, MAT.wheel, mx(0, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, a, 0, 0, w + 0.03, r * 0.5, st.w * (r / 0.33)), st.rim);
    }
    if (style === 'bus') {
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.64, w + 0.01, r * 0.64), 0x9aa1a8);
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.5, w + 0.02, r * 0.5), 0xc9ced3);
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.3, w + 0.03, r * 0.3), 0x5a6067);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; M.add(GEO.cyl8, MAT.wheel, mx(0, Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22, 0, 0, Math.PI / 2, 0.022, w + 0.05, 0.022), 0xd8dcdf); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; M.add(GEO.cyl8, MAT.wheel, mx(0, Math.cos(a) * r * 0.41, Math.sin(a) * r * 0.41, 0, 0, Math.PI / 2, 0.035, w + 0.025, 0.035), 0x3a3f45); }
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.1, w + 0.06, r * 0.1), 0xe8eaec);
    } else {
      // 알로이 휠: 바깥 림(밝게) → 안쪽 어둡게 → 스포크 → 허브
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.69, w + 0.014, r * 0.69), st.rim);
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.6, w + 0.02, r * 0.6), 0x1d1f22);
      M.add(GEO.cyl, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.16, w + 0.04, r * 0.16), st.rim);
      M.add(GEO.cyl8, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.07, w + 0.05, r * 0.07), 0x2a2c30);
    }
  } else {
    M.add(GEO.cyl8, MAT.wheel, mx(0, 0, 0, 0, 0, Math.PI / 2, r * 0.5, w + 0.02, r * 0.5), st.rim);
  }
  M.build(spin, { cast: !lod });
  return spin;
}
function addWheels(obj, parent, positions, r, w, style, lod) {
  if (lod) {
    // 멀리 보이는 차: 바퀴 4개를 한 덩어리로 (그리기 횟수 4 → 1, 태블릿에서 빨라져요)
    const M = new Merger(), st = WHEEL_STYLE[style] || WHEEL_STYLE.std;
    for (const p of positions) {
      const ww = p.w || w;
      M.add(GEO.cyl, MAT.wheel, mx(p.x, r, p.z, 0, 0, Math.PI / 2, r, ww, r), 0x151515);
      M.add(GEO.cyl8, MAT.wheel, mx(p.x, r, p.z, 0, 0, Math.PI / 2, r * 0.62, ww + 0.02, r * 0.62), st.rim);
      const pivot = new THREE.Object3D(), spin = new THREE.Object3D(); pivot.position.set(p.x, r, p.z); pivot.add(spin);
      obj.wheels.push({ pivot, spin, front: p.front, r });
    }
    M.build(parent, { cast: false });
    return;
  }
  for (const p of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(p.x, r, p.z);
    const spin = makeWheel(r, p.w || w, style, lod);
    pivot.add(spin);
    parent.add(pivot);
    obj.wheels.push({ pivot, spin, front: p.front, r });
  }
}

// ===== 승용차 =====
const PROFILES = {
  sedan: { wb: 0.585, hood: 0.53, trunk: 0.6, low: [[0, 0], [0, 0.585], [0.025, 0.65], [0.12, 0.655], [0.3, 0.632], [0.72, 0.6], [0.8, 0.585], [0.955, 0.535], [1, 0.5], [1, 0]], cab: [[0.115, 0.6], [0.31, 0.965], [0.6, 0.97], [0.78, 0.6]] },
  sedan_l: { wb: 0.585, hood: 0.54, trunk: 0.61, low: [[0, 0], [0, 0.59], [0.025, 0.652], [0.14, 0.66], [0.31, 0.638], [0.72, 0.61], [0.8, 0.595], [0.955, 0.545], [1, 0.51], [1, 0]], cab: [[0.13, 0.61], [0.305, 0.965], [0.615, 0.97], [0.79, 0.61]] },
  coupe: { wb: 0.6, hood: 0.52, trunk: 0.6, low: [[0, 0], [0, 0.56], [0.03, 0.62], [0.14, 0.625], [0.7, 0.59], [0.8, 0.575], [0.955, 0.525], [1, 0.49], [1, 0]], cab: [[0.12, 0.6], [0.33, 0.96], [0.6, 0.96], [0.79, 0.59]] },
  hatch: { wb: 0.67, hood: 0.54, trunk: 0.63, low: [[0, 0], [0, 0.57], [0.02, 0.64], [0.2, 0.64], [0.74, 0.62], [0.81, 0.605], [0.96, 0.56], [1, 0.525], [1, 0]], cab: [[0.03, 0.63], [0.1, 0.96], [0.6, 0.97], [0.79, 0.62]] },
  cuv: { wb: 0.64, hood: 0.55, trunk: 0.63, low: [[0, 0], [0, 0.575], [0.02, 0.64], [0.2, 0.64], [0.76, 0.62], [0.83, 0.605], [0.965, 0.57], [1, 0.535], [1, 0]], cab: [[0.04, 0.63], [0.12, 0.95], [0.62, 0.96], [0.81, 0.62]] },
  suv: { wb: 0.6, hood: 0.57, trunk: 0.63, low: [[0, 0], [0, 0.575], [0.02, 0.63], [0.2, 0.635], [0.8, 0.63], [0.86, 0.618], [0.97, 0.595], [1, 0.56], [1, 0]], cab: [[0.04, 0.63], [0.07, 0.97], [0.7, 0.98], [0.84, 0.63]], bow: [0.11, 0.07], lean: [0.12, 0.08] },
  suv_l: { wb: 0.6, hood: 0.58, trunk: 0.63, low: [[0, 0], [0, 0.58], [0.02, 0.63], [0.2, 0.635], [0.81, 0.63], [0.87, 0.62], [0.97, 0.602], [1, 0.57], [1, 0]], cab: [[0.035, 0.63], [0.06, 0.97], [0.71, 0.98], [0.85, 0.63]], bow: [0.1, 0.07], lean: [0.1, 0.07] },
  mpv: { wb: 0.6, hood: 0.52, trunk: 0.6, low: [[0, 0], [0, 0.55], [0.02, 0.6], [0.2, 0.605], [0.84, 0.6], [0.9, 0.588], [0.975, 0.555], [1, 0.51], [1, 0]], cab: [[0.02, 0.6], [0.04, 0.97], [0.74, 0.98], [0.88, 0.6]], bow: [0.11, 0.06], lean: [0.14, 0.06] },
  boxy: { wb: 0.7, hood: 0.52, trunk: 0.6, low: [[0, 0], [0, 0.56], [0.02, 0.6], [0.2, 0.605], [0.86, 0.6], [0.92, 0.592], [0.98, 0.565], [1, 0.525], [1, 0]], cab: [[0.02, 0.6], [0.03, 0.98], [0.8, 0.98], [0.9, 0.6]], bow: [0.07, 0.05], lean: [0.08, 0.04] },
  pickup: { wb: 0.62, hood: 0.6, trunk: 0.62, bed: 0.4, low: [[0, 0], [0, 0.585], [0.01, 0.62], [0.72, 0.62], [0.82, 0.612], [0.97, 0.595], [1, 0.56], [1, 0]], cab: [[0.4, 0.62], [0.42, 0.97], [0.66, 0.98], [0.79, 0.62]], bow: [0.09, 0.03], lean: [0.1, 0.02] },
  // 볼타(테슬라 느낌): 짧은 보닛 · 길게 흘러내리는 지붕 · 그릴 없는 매끈한 앞
  fastback: { wb: 0.61, hood: 0.5, trunk: 0.6, low: [[0, 0], [0, 0.555], [0.03, 0.6], [0.14, 0.61], [0.72, 0.58], [0.8, 0.565], [0.95, 0.51], [1, 0.465], [1, 0]], cab: [[0.1, 0.6], [0.33, 0.97], [0.57, 0.97], [0.79, 0.58]], bow: [0.16, 0.1] },
  cuvf: { wb: 0.62, hood: 0.53, trunk: 0.62, low: [[0, 0], [0, 0.565], [0.03, 0.63], [0.2, 0.63], [0.78, 0.61], [0.85, 0.592], [0.96, 0.545], [1, 0.5], [1, 0]], cab: [[0.04, 0.62], [0.2, 0.95], [0.58, 0.96], [0.8, 0.61]], bow: [0.15, 0.09] },
  // 엣지트럭(사이버트럭 느낌): 각진 삼각형 지붕 하나 · 납작한 앞 · 스테인리스 판
  cyber: { wb: 0.65, hood: 0.6, trunk: 0.6, low: [[0, 0], [0, 0.585], [0.01, 0.6], [0.9, 0.6], [0.985, 0.588], [1, 0.575], [1, 0]], cab: [[0.0, 0.6], [0.49, 0.985], [0.52, 0.985], [0.92, 0.6]], bow: [0.03, 0.01], lean: [0.3, 0] },
  // 스카이로드(로드스터 느낌): 아주 낮고 넓은 2인승
  roadster: { wb: 0.6, hood: 0.46, trunk: 0.55, low: [[0, 0], [0, 0.5], [0.03, 0.575], [0.2, 0.61], [0.62, 0.565], [0.8, 0.555], [0.93, 0.48], [1, 0.42], [1, 0]], cab: [[0.17, 0.57], [0.36, 0.95], [0.52, 0.95], [0.73, 0.56]], bow: [0.17, 0.11] },
  gwagon: { wb: 0.59, hood: 0.58, trunk: 0.6, low: [[0, 0], [0, 0.575], [0.02, 0.6], [0.82, 0.6], [0.9, 0.596], [0.99, 0.586], [1, 0.565], [1, 0]], cab: [[0.06, 0.6], [0.07, 0.98], [0.74, 0.98], [0.78, 0.6]], bow: [0.04, 0.02], lean: [0.03, 0.01] },
};


// ===== 차종별 실내 (사진 참고: 색 · 운전대 · 화면 배치 · 무드등) =====
// bay: 5시리즈급 — 짙은 대시 · 휘어진 하나의 큰 화면 · 굵은 납작 운전대 · 파란 무드등 · 갈색 가죽
// zenW: 제네시스 대형(GV80·G90급) — 흰 퀼팅 가죽 · 계기판~가운데 이어진 긴 화면 · 2스포크 · 보라 무드등
// zen70: G70급 — 검은 대시 · 아날로그 두 눈 계기판 · 위로 솟은 화면 · 4스포크 · 밝은 회색 퀼팅
// grn7: 그랜저(GN7) 캘리그래피 — 흰 운전대(가로 한 줄 스포크) · 긴 화면 · 구릿빛 띠 · 주황 무드등
// pleosR: 더 뉴 그랜저 — 붉은 갈색 가죽 · 운전대 앞 얇은 띠 화면 · 가운데 큰 태블릿 화면 · 주황 무드등
// pleosK: 디 올 뉴 투싼 — 검은 실내 · 띠 화면 + 큰 태블릿 화면 · 하늘색 무드등
// pleosS: 더 뉴 싼타페 — 갈색 실내 · 띠 화면 + 큰 태블릿 화면 · 따뜻한 무드등
// pleosB: 디 올 뉴 아반떼 — 베이지 실내 · 띠 화면 + 큰 태블릿 화면 · 문짝 둥근 스피커 · 흰 무드등
const CABIN = {
  bay: { dash: 0x222326, top: 0x18191b, seat: 0x5a3d2f, door: 0x2b2c2f, band: 0x6f7377, amb: 0x2f86ff, rim: 0x1a1a1c, pad: 0x1a1a1c, wheel: 'bay', layout: 'curved' },
  zenW: { dash: 0xe7e3db, top: 0x343f4b, seat: 0xece8df, door: 0xe9e5dd, band: 0x2b333c, amb: 0x9b6dff, rim: 0xe9e6df, pad: 0xe9e6df, wheel: 'zen2', layout: 'pano', quilt: true },
  zen70: { dash: 0x1d1e21, top: 0x141517, seat: 0xd6d3cc, door: 0x232427, band: 0x8f949a, amb: null, rim: 0x18181a, pad: 0x18181a, wheel: 'zen4', layout: 'float', quilt: true, analog: true },
  grn7: { dash: 0xc9c6bf, top: 0x1c1d20, seat: 0xd8d6d1, door: 0xe8d9c0, band: 0xa67b4b, amb: 0xffa04a, rim: 0xf0efeb, pad: 0xf0efeb, wheel: 'ring1', layout: 'pano' },
  pleosR: { dash: 0x7a3428, top: 0x6b2b21, seat: 0x7f362b, door: 0x7a3428, band: 0x9a6c4a, amb: 0xff8a3a, rim: 0x6e2c22, pad: 0x6e2c22, wheel: 'pleos', layout: 'slim' },
  volta: { dash: 0x1c1d1f, top: 0x161719, seat: 0xe9e7e2, door: 0x232427, band: 0x8a6f55, amb: 0x5fc9ff, rim: 0x1a1a1c, pad: 0x1a1a1c, wheel: 'std', layout: 'tablet' },
  pleosK: { dash: 0x24262a, top: 0x1a1b1e, seat: 0x3a3c40, door: 0x2a2c30, band: 0x7d8288, amb: 0x5fd0ff, rim: 0x1c1d20, pad: 0x1c1d20, wheel: 'pleos', layout: 'slim' },
  pleosS: { dash: 0x5a4a3c, top: 0x2a2623, seat: 0x6b5847, door: 0x5f4e40, band: 0x9a8a78, amb: 0xffc27a, rim: 0x2b2724, pad: 0x2b2724, wheel: 'pleos', layout: 'slim' },
  pleosB: { dash: 0xcbb894, top: 0xbba784, seat: 0xd8c7a6, door: 0xd3c19f, band: 0xa8987a, amb: 0xfff3dc, rim: 0xcdb995, pad: 0xcdb995, wheel: 'pleos', layout: 'slim', speakers: true },
};
export function cabinOf(id) {
  if (!id) return null;
  if (id === 'hb_grandia') return 'pleosR';
  if (id === 'hb_grandia_c') return 'grn7';
  if (id === 'hb_adel' || id === 'hb_ionix3') return 'pleosB'; // 디 올 뉴 아반떼
  if (id === 'hb_tour') return 'pleosK'; // 디 올 뉴 투싼 (5세대)
  if (id === 'hb_santaro') return 'pleosS'; // 더 뉴 싼타페
  if (id === 'zn_70' || id === 'zn_gt') return 'zen70';
  if (id.startsWith('zn_')) return 'zenW';
  if (id.startsWith('bm_')) return 'bay';
  if (id.startsWith('vt_')) return 'volta'; // 계기판 없이 가운데 큰 가로 화면 하나
  return null;
}
const _cabMat = new Map();
function cabMat(color, opts = {}) {
  const k = color + '|' + (opts.quilt ? 'q' : '') + (opts.basic ? 'b' : '');
  if (_cabMat.has(k)) return _cabMat.get(k);
  let m;
  if (opts.basic) m = new THREE.MeshBasicMaterial({ color });
  else if (opts.quilt) {
    // 다이아몬드 퀼팅 무늬 가죽
    const c = new THREE.Color(color), hex = '#' + c.getHexString(), dk = '#' + c.clone().multiplyScalar(0.8).getHexString();
    const t = canvasTex(64, 64, (g, w, h) => { g.fillStyle = hex; g.fillRect(0, 0, w, h); g.strokeStyle = dk; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.closePath(); g.stroke(); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5);
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 });
  } else m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  _cabMat.set(k, m); return m;
}
// ===== 매끈한 차체 만들기 =====
// 길이 방향(z)으로 정거장(단면)을 늘어놓고, 단면은 둥근 사각형 → 이어 붙이면 몸통 (법선을 공유해서 부드럽게 보임)
function loftGeo(rings, K, caps, nx = 8) {
  // rings: [{ pts: [[x,y],...] (K개, 닫힌 고리: 오른쪽 반 아래→위, 이어서 왼쪽 반 위→아래), z }]
  const pos = [], idx = [];
  for (const R of rings) for (const [x, y] of R.pts) pos.push(x, y, R.z);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < K; j++) {
    const a = i * K + j, b = i * K + (j + 1) % K, c = (i + 1) * K + (j + 1) % K, d = (i + 1) * K + j;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (!caps) return g;
  // 앞 · 뒤 마개: 가로 띠를 잘게 나눈 판 (나중에 차 앞 · 뒤를 둥글게 휘어도 접히지 않게)
  const parts = [g], m = K / 2;
  for (const [ri, dir] of [[0, -1], [rings.length - 1, 1]]) {
    const R = rings[ri], cp = [], ci = [];
    for (let j = 0; j <= m; j++) for (let i = 0; i <= nx; i++) cp.push(R.pts[j][0] * (i / nx * 2 - 1), R.pts[j][1], R.z);
    for (let j = 0; j < m; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1;
      if (dir > 0) ci.push(a, b, c, a, c, d); else ci.push(a, c, b, a, d, c);
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals(); parts.push(cg);
  }
  const mg = mergeGeometries(parts.map((q) => q.toNonIndexed()), false); parts.forEach((q) => q.dispose()); return mg;
}
// 단면 치수: 그 자리(z)의 윗선 · 아랫선 · 반폭 · 모서리 둥글기. 앞뒤 끝 10cm 는 안으로 말아 넣어 범퍼 모서리를 둥글게
export function carSection({ L, W, topAt, botAt, sharp = false, bevel = sharp ? 0.03 : 0.1, inset = sharp ? 0.015 : 0.07 }) {
  const hw0 = W / 2 - 0.01;
  return (z) => {
    const d = L / 2 - Math.abs(z), q = d >= bevel ? 0 : 1 - Math.max(0, d) / bevel, ins = inset * (1 - Math.sqrt(Math.max(0, 1 - q * q)));
    const yt0 = topAt(z), yt = yt0 - ins * 1.2, yb = Math.min(botAt(z), yt0 - 0.06) + ins * 0.5, h = Math.max(0.04, yt - yb);
    const tz = Math.abs(z) / (L / 2), endR = 0.03 + 0.06 * Math.max(0, (tz - 0.86) / 0.14);
    if (sharp) return { yt, yb, hw: hw0 - ins, rb: 0.03, rt: 0.035, crown: 0.004 * W }; // 각진 차: 모서리를 거의 안 굴림
    return { yt, yb, hw: hw0 - ins, rb: Math.min(0.07, h * 0.25), rt: Math.min(0.11 + endR, h * 0.42), crown: 0.025 * W };
  };
}
// 그 높이(y)에서 차체 반폭 (등 · 그릴을 차체 겉면에 딱 붙일 때 씀)
export function secHalf(s, y) {
  if (y <= s.yb) return s.hw - s.rb;
  if (y >= s.yt) return s.hw - s.rt;
  if (y < s.yb + s.rb) { const dy = s.yb + s.rb - y; return s.hw - s.rb + Math.sqrt(Math.max(0, s.rb * s.rb - dy * dy)); }
  if (y > s.yt - s.rt) { const dy = y - (s.yt - s.rt); return s.hw - s.rt + Math.sqrt(Math.max(0, s.rt * s.rt - dy * dy)); }
  return s.hw;
}
// 아래 몸통: 단면은 아래 · 위 모서리가 둥근 사각형 + 옆구리 살짝 볼록
export function carLoft({ L, lod, sec, arches, ar }) {
  const nb = lod ? 2 : 3, nt = lod ? 3 : 6;
  // 정거장: 끝으로 갈수록 · 바퀴집 둘레는 촘촘하게
  const zs = new Set(); const N = lod ? 8 : 40;
  for (let i = 0; i <= N; i++) { const t = i / N, u = 0.5 - 0.5 * Math.cos(t * Math.PI); zs.add(+(-L / 2 + u * L).toFixed(4)); }
  for (const za of arches) for (let k = -6; k <= 6; k += lod ? 2 : 1) { const z = za + (k / 6) * (ar + 0.01); if (Math.abs(z) < L / 2) zs.add(+z.toFixed(4)); }
  for (const d of lod ? [0.02, 0.055, 0.1] : [0.01, 0.025, 0.045, 0.07, 0.1]) for (const s of [1, -1]) zs.add(+(s * (L / 2 - d)).toFixed(4));
  const Z = [...zs].sort((a, b) => a - b);
  let K = 0;
  const rings = Z.map((z) => {
    const { yt, yb, hw, rb, rt, crown } = sec(z);
    const half = [[0, yb]];
    for (let k = 0; k <= nb; k++) { const a = -Math.PI / 2 + (k / nb) * Math.PI / 2; half.push([hw - rb + Math.cos(a) * rb, yb + rb + Math.sin(a) * rb]); }
    for (const t of [0.33, 0.66]) { const y = yb + rb + (yt - rt - yb - rb) * t; half.push([hw * (1 + 0.012 * Math.sin(t * Math.PI)), y]); }
    for (let k = 0; k <= nt; k++) { const a = (k / nt) * Math.PI / 2; half.push([hw - rt + Math.cos(a) * rt, yt - rt + Math.sin(a) * rt]); }
    half.push([(hw - rt) * 0.5, yt + crown * 0.75]); half.push([0, yt + crown]);
    const ring = half.slice(); for (let k = half.length - 2; k >= 1; k--) ring.push([-half[k][0], half[k][1]]);
    K = ring.length; return { z, pts: ring };
  });
  return loftGeo(rings, K, true, lod ? 4 : 8);
}
// 캐빈: 허리선(beltAt)에서 지붕(roofAt)까지. 옆 유리 · 경사 유리(앞 · 뒤) / 지붕 · 필러(모서리)는 차체 색
// pillars: [[z, 반폭]] 검은 기둥(B · C필러) / solidAt(z): 그 자리 옆면이 유리가 아니라 철판 (세단 C필러 · SUV D필러)
export function carCabin({ W, lod, z0, z1, zr0, zr1, pillars = [], solidAt = null, edges = [], roofAt, beltAt, bodyOnly, glassZ = null, sharp = false }) {
  const hwB = W * 0.475, hwR = W * 0.415, rr = sharp ? 0.025 : 0.07, na = lod ? 2 : 4, N = lod ? 8 : 30;
  const zs = new Set();
  for (let i = 0; i <= N; i++) zs.add(+(z0 + (z1 - z0) * i / N).toFixed(4));
  const extra = [zr0, zr1, zr0 - 0.03, zr1 + 0.03, ...edges, ...(glassZ || [])];
  for (const [zp, hp] of pillars) extra.push(zp - hp, zp + hp);
  for (const z of extra) if (z > z0 && z < z1) zs.add(+z.toFixed(4));
  const Z = [...zs].sort((a, b) => a - b);
  // 단면 (오른쪽 반: 허리 → 지붕 모서리 → 지붕 가운데) — 구간 종류: s 옆, c 모서리, t 지붕
  const kinds = [];
  const ringAt = (z) => {
    const yb = beltAt(z), yr = Math.max(yb + 0.001, roofAt(z)), h = yr - yb, r = Math.min(rr, h * 0.45);
    const half = [[hwB, yb], [hwB + (hwR - hwB) * 0.5, yb + (h - r) * 0.5], [hwR, yr - r]];
    for (let k = 1; k <= na; k++) { const a = (k / na) * Math.PI / 2; half.push([hwR - r + Math.cos(a) * r, yr - r + Math.sin(a) * r]); }
    half.push([0, yr + 0.02 * Math.min(1, h / 0.3)]);
    return half;
  };
  const h0 = ringAt((z0 + z1) / 2); const HN = h0.length; // 반쪽 점 수
  for (let j = 0; j < HN - 1; j++) kinds.push(j < 2 ? 's' : j < HN - 2 ? 'c' : 't');
  const pos = { paint: [], glass: [], black: [] };
  const quad = (arr, A, B, Cc, D) => arr.push(...A, ...D, ...B, ...B, ...D, ...Cc);
  for (let i = 0; i < Z.length - 1; i++) {
    const za = Z[i], zb = Z[i + 1], RA = ringAt(za), RB = ringAt(zb), zm = (za + zb) / 2;
    const slope = zm < zr0 || zm > zr1, pill = pillars.some(([zp, hp]) => Math.abs(zm - zp) < hp), noGlass = bodyOnly || (glassZ && (zm < glassZ[0] || zm > glassZ[1]));
    for (const sg of [1, -1]) for (let j = 0; j < HN - 1; j++) {
      const k = kinds[j];
      const solid = k === 's' && (noGlass || (solidAt && solidAt(zm, j)));
      const arr = k === 't' ? (slope && !noGlass ? pos.glass : pos.paint) : k === 'c' ? pos.paint : (solid ? pos.paint : pill ? pos.black : pos.glass);
      const A = [sg * RA[j][0], RA[j][1], za], B = [sg * RA[j + 1][0], RA[j + 1][1], za], Cc = [sg * RB[j + 1][0], RB[j + 1][1], zb], D = [sg * RB[j][0], RB[j][1], zb];
      if (sg > 0) quad(arr, A, D, Cc, B); else quad(arr, A, B, Cc, D);
    }
  }
  // 지붕 · 필러 · 유리는 이웃 면끼리 법선을 나눠 써서 매끈하게 (면마다 따로면 줄무늬처럼 각져 보여요). 각진 차는 일부러 그대로
  const mk = (a, smoothIt) => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.length ? a : [0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); if (smoothIt && a.length) { const q = mergeVertices(g, 1e-4); g.dispose(); g = q; } g.computeVertexNormals(); return g; };
  return { paint: mk(pos.paint, !sharp), glass: mk(pos.glass, !sharp), black: mk(pos.black, false) };
}

export function buildCar(spec, opts = {}) {
  const L = spec.len, W = spec.wid, H = spec.hei, lod = !!opts.lod;
  const P = PROFILES[spec.body] || PROFILES.sedan;
  const box3 = spec.body === 'sedan' || spec.body === 'sedan_l' || spec.body === 'coupe' || spec.body === 'fastback' || spec.body === 'roadster'; // 트렁크가 따로 있는 차
  const paint = paintMat(opts.color || '#cccccc');
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const obj = { group, body, wheels: [], spec, isBus: false, doors: [], wipers: [], mirrors: [] };
  const r = clamp(0.17 * H + 0.075, 0.3, 0.4); // 바퀴: 실제 차 크기 (준중형 0.32m · SUV 0.36m쯤)
  const wb = L * P.wb, fo = (L - wb) * 0.47;
  const zF = L / 2 - fo, zR = zF - wb;
  const yb = clamp(0.21 * H + 0.05, 0.31, 0.43) * 0.62; // 차 바닥 높이 (실내 자리와 맞물려 있어서 그대로 둠)
  const toX = (f) => (f - 0.5) * L;
  const belt = P.cab[0][1] * H;
  const HW = W / 2, yBump = yb + 0.22; // yBump: 범퍼 선 (여기서 위는 살짝 눕고, 아래는 안으로 말려 들어감)
  const [bowF, bowR] = P.bow || [0.17, 0.1], [leanF, leanR] = P.lean || [0.24, 0.12];
  // 실제 차처럼 빚기: 앞뒤 끝은 좁아지고 · 위에서 보면 앞 · 뒤가 둥글게 휘고 · 앞 얼굴은 살짝 누웠고 · 범퍼 밑은 안으로 말려 들어가고 · 창문 쪽은 안으로 기울고(텀블홈)
  const warp = (x, y, z, o) => {
    const tz = Math.min(1, Math.abs(z) / (L / 2));
    let f = 1 - 0.11 * tz ** 4 - 0.03 * tz * tz;
    if (y > belt) f *= 1 - 0.17 * Math.min(1, (y - belt) / (H - belt));
    else f *= 1 - 0.04 * ((belt - y) / belt) ** 2;
    const e = tz <= 0.8 ? 0 : (tz - 0.8) / 0.2, w = e * e * (3 - 2 * e), sg = z < 0 ? -1 : 1;
    const xr = Math.min(1.25, Math.abs(x) / HW), dy = y - yBump;
    const dz = (sg > 0 ? bowF : bowR) * xr * xr + (dy > 0 ? (sg > 0 ? leanF : leanR) * dy : 0.9 * dy * dy);
    o[0] = x * f; o[1] = y; o[2] = z - sg * dz * w;
  };
  const _p = [0, 0, 0], _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0];
  const deform = (g) => {
    const p = g.attributes.position, n = g.attributes.normal, e = 1e-3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      warp(x, y, z, _p);
      if (n) {
        // 법선도 같이 휘어요 (면을 다시 계산하면 각져 보여서, 빚은 만큼만 돌림)
        warp(x + e, y, z, _a); warp(x, y + e, z, _b); warp(x, y, z + e, _c);
        const ax = _a[0] - _p[0], ay = _a[1] - _p[1], az = _a[2] - _p[2], bx = _b[0] - _p[0], by = _b[1] - _p[1], bz = _b[2] - _p[2], cx = _c[0] - _p[0], cy2 = _c[1] - _p[1], cz2 = _c[2] - _p[2];
        const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        const X = nx * (by * cz2 - bz * cy2) + ny * (cy2 * az - cz2 * ay) + nz * (ay * bz - az * by);
        const Y = nx * (bz * cx - bx * cz2) + ny * (cz2 * ax - cx * az) + nz * (az * bx - ax * bz);
        const Z = nx * (bx * cy2 - by * cx) + ny * (cx * ay - cy2 * ax) + nz * (ax * by - ay * bx);
        const k = 1 / (Math.hypot(X, Y, Z) || 1); n.setXYZ(i, X * k, Y * k, Z * k);
      }
      p.setXYZ(i, _p[0], _p[1], _p[2]);
    }
    p.needsUpdate = true;
    if (n) n.needsUpdate = true; else g.computeVertexNormals();
  };
  const M = new Merger({ deform });

  // 차체: 길이 방향으로 단면(둥근 사각형)을 이어 붙인 매끈한 몸통 + 바퀴집
  const ar = r + 0.04, cy = r;
  const a0 = Math.asin(clamp((yb - cy) / ar, -1, 1));
  const lowTop = P.low.slice(1, -1).map(([f, y]) => [toX(f), y * H]).sort((a, b) => a[0] - b[0]);
  const topAt = (z) => { if (z <= lowTop[0][0]) return lowTop[0][1]; for (let k = 0; k < lowTop.length - 1; k++) { const A = lowTop[k], B = lowTop[k + 1]; if (z <= B[0]) { const t = (z - A[0]) / Math.max(1e-6, B[0] - A[0]), u = t * t * (3 - 2 * t); return A[1] + (B[1] - A[1]) * (0.35 * t + 0.65 * u); } } return lowTop[lowTop.length - 1][1]; };
  const botAt = (z) => { let y = yb; for (const za of [zF, zR]) { const d = Math.abs(z - za); if (d < ar) y = Math.max(y, cy + Math.sqrt(ar * ar - d * d)); } return y; };
  const sharp = spec.body === 'cyber';
  const sec = carSection({ L, W, topAt, botAt, sharp });
  M.add(carLoft({ L, lod, sec, arches: [zF, zR], ar }), paint);
  // 바퀴집 안쪽 (검은 안감: 반대편이 비쳐 보이지 않게)
  for (const za of [zF, zR]) { const lr = Math.min(ar - 0.02, topAt(za) - cy - 0.04); M.add(lod ? GEO.cyl8 : GEO.cyl, MAT.under, mx(0, cy, za, 0, 0, Math.PI / 2, lr, W - 0.36, lr)); }
  M.add(GEO.box, MAT.under, mx(0, yb + 0.02, 0, 0, 0, 0, W - 0.3, 0.06, L - 0.6));

  // --- 겉면에 붙이는 부품 도우미 ---
  const LIFT = lod ? 0.02 : 0.012;
  const sF = sec(L / 2), sR = sec(-L / 2);
  // 가로 판 (앞 sg=1 · 뒤 sg=-1 얼굴에 붙는 그릴 · 범퍼 · 등): 가로로 잘게 나눠서 둥근 얼굴을 따라 휘어요
  const slab = (mat, sg, x0, x1, y0, y1, out = 0.02, d = 0.03) => {
    const xe = secHalf(sg > 0 ? sF : sR, (y0 + y1) / 2) - 0.005; x0 = Math.max(x0, -xe); x1 = Math.min(x1, xe);
    const w = x1 - x0; if (w < 0.01 || y1 - y0 < 0.004) return;
    const g = new THREE.BoxGeometry(w, y1 - y0, d, Math.max(1, Math.ceil(w / (lod ? 0.3 : 0.12))), 1, 1);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, sg * (L / 2 + out - d / 2));
    M.add(g, mat); g.dispose();
  };
  // 모서리를 돌아 옆구리까지 감기는 띠 (요즘 차의 랩어라운드 램프): 얼굴의 x0 에서 시작해 모서리를 돌아 back 만큼 옆으로
  const wrap = (mat, sg, s, y0, y1, x0, back, lift = LIFT) => {
    const sE = sg > 0 ? sF : sR, pos = [], idx = [], nf = lod ? 2 : 4;
    const xe0 = secHalf(sE, y0), xe1 = secHalf(sE, y1);
    if (x0 > Math.min(xe0, xe1) - 0.01) x0 = Math.min(xe0, xe1) - 0.01;
    const put = (xa, xb, z) => pos.push(s * xa, y0, sg * z, s * xb, y1, sg * z);
    for (let i = 0; i <= nf; i++) { const t = i / nf; put(x0 + (xe0 - x0) * t, x0 + (xe1 - x0) * t, L / 2 + lift); }
    if (back > 0) {
      const ds = (lod ? [0.02, 0.055, 0.1] : [0.01, 0.025, 0.045, 0.07, 0.1]).filter((d) => d < back - 0.005);
      for (let d = 0.1 + (lod ? 0.16 : 0.08); d < back - 0.03; d += lod ? 0.16 : 0.08) ds.push(d);
      ds.push(back);
      for (const d of ds) { const sz = sec(sg * (L / 2 - d)); put(secHalf(sz, y0) + lift, secHalf(sz, y1) + lift, L / 2 - d); }
    }
    const flip = s * sg < 0;
    for (let k = 0; k < pos.length / 6 - 1; k++) { const a = 2 * k, b = a + 1, c = a + 2, d = a + 3; if (flip) idx.push(a, d, c, a, b, d); else idx.push(a, c, d, a, d, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    M.add(g, mat); g.dispose();
  };
  const wrap2 = (mat, sg, y0, y1, x0, back, lift) => { wrap(mat, sg, 1, y0, y1, x0, back, lift); wrap(mat, sg, -1, y0, y1, x0, back, lift); };

  // 캐빈: 유리 · 지붕 · 필러를 한 몸으로 (경사 유리 가장자리가 A필러, 가운데 검은 B필러, 뒤는 차체 색 C · D필러)
  const cab = P.cab.map(([f, y]) => [toX(f), y * H]);
  const cw = W * 0.84;
  const roofLen = cab[2][0] - cab[1][0];
  const cz = cab.map((c) => c[0]), zB = cab[1][0] + roofLen * 0.52;
  const roofAt = sharp ? (z) => (z <= cz[1] ? cab[0][1] + (cab[1][1] - cab[0][1]) * clamp((z - cz[0]) / (cz[1] - cz[0]), 0, 1) : z >= cz[2] ? cab[3][1] + (cab[2][1] - cab[3][1]) * clamp((cz[3] - z) / (cz[3] - cz[2]), 0, 1) : cab[1][1])
    : (z) => { if (z <= cz[1]) { const t = clamp((z - cz[0]) / Math.max(1e-6, cz[1] - cz[0]), 0, 1); return cab[0][1] + (cab[1][1] - cab[0][1]) * Math.sin(t * Math.PI / 2) ** 0.8; } if (z >= cz[2]) { const t = clamp((cz[3] - z) / Math.max(1e-6, cz[3] - cz[2]), 0, 1); return cab[3][1] + (cab[2][1] - cab[3][1]) * Math.sin(t * Math.PI / 2) ** 0.75; } const t = (z - cz[1]) / Math.max(1e-6, cz[2] - cz[1]); return cab[1][1] + 0.025 * Math.sin(t * Math.PI); };
  const zDr = Math.max(zR + ar + 0.03, cz[0] + 0.2); // 뒷문 뒤끝 (뒷바퀴집 바로 앞)
  {
    const pillars = [[zB, 0.055]], edges = [];
    let solidAt = null;
    if (spec.body === 'pickup') { const zc = cz[1] + 0.14; solidAt = (z) => z < zc; edges.push(zc); }
    else if (box3) {
      // 세단 · 쿠페: 뒷유리 옆은 차체 색 C필러 (옆 유리는 아래쪽이 조금 더 뒤까지)
      const zu = cz[1] + 0.05, zl = cz[1] - 0.09; solidAt = (z, j) => z < (j ? zu : zl); edges.push(zu, zl);
    } else if (spec.body !== 'cyber') {
      // 해치백 · SUV · 승합: 맨 뒤 D필러는 차체 색, 뒷문 뒤에 검은 C필러 하나 더
      const zd = cz[0] + Math.max(0.17, 0.75 * (cz[1] - cz[0])); solidAt = (z, j) => z < (j ? zd : zd - 0.05); edges.push(zd, zd - 0.05);
      if (zDr - zd > 0.22 && zB - zDr > 0.5) pillars.push([zDr - 0.02, 0.045]);
    }
    const C = carCabin({ W, lod, z0: cz[0], z1: cz[3], zr0: cz[1], zr1: cz[2], pillars, solidAt, edges, roofAt, beltAt: (z) => topAt(z) - 0.07, sharp, glassZ: sharp ? [toX(0.37), toX(0.74)] : null });
    M.add(C.paint, paint); M.add(C.glass, MAT.glass); M.add(C.black, MAT.black);
  }
  const suvish = spec.body === 'suv' || spec.body === 'suv_l' || spec.body === 'cuv' || spec.body === 'gwagon' || spec.body === 'mpv' || spec.body === 'cuvf';
  for (const s of [1, -1]) {
    // 사이드 스커트 · 창문 아래 검은 몰딩 · 문 틈
    M.add(GEO.box, MAT.trim, mx(s * (W / 2 - 0.01), yb + 0.08, (zF + zR) / 2, 0, 0, 0, 0.05, 0.1, wb - 2 * ar - 0.1));
    { // 창문 아래 검은 몰딩: 유리 바깥, 허리선 기울기를 따라
      const za = (box3 ? cz[1] - 0.09 : cz[0] + 0.12), zb2 = cz[3] - 0.16, ya = topAt(za), yb2 = topAt(zb2), len = Math.hypot(zb2 - za, yb2 - ya);
      M.add(GEO.box, MAT.black, mx(s * (W * 0.475 + 0.003), (ya + yb2) / 2 - 0.012, (za + zb2) / 2, -Math.atan2(yb2 - ya, zb2 - za), 0, 0, 0.022, 0.04, len));
    }
    const two = spec.body === 'hatch' && L < 3.7 || spec.body === 'roadster' || (spec.body === 'coupe' && L < 4.5);
    const zDf = Math.min(cab[3][0] - 0.05, zF - ar - 0.06);
    const doorZs = two ? [zDf, zB - 0.45] : spec.body === 'pickup' ? [zDf, zB, cz[0] + 0.06] : [zDf, zB, zDr];
    for (const dz of doorZs) M.add(GEO.box, MAT.trim, mx(s * (W / 2 + 0.002), (yb + 0.2 + belt) / 2, dz, 0, 0, 0, 0.012, belt - yb - 0.26, lod ? 0.018 : 0.009));
    if (!lod) {
      M.add(GEO.box, MAT.chrome, mx(s * (W / 2 + 0.003), belt - 0.06, (cab[0][0] + cab[3][0]) / 2, 0, 0, 0, 0.012, 0.018, cab[3][0] - cab[0][0] - 0.3));
      for (const dz of two ? [zB - 0.3] : [zB + 0.38, Math.min(zB - 0.42, zDr + 0.32)]) M.add(GEO.box, spec.ev ? MAT.trim : MAT.chrome, mx(s * (W / 2 + 0.01), belt - 0.15, dz, 0, 0, 0, 0.022, 0.03, 0.19));
      for (const za of [zF, zR]) M.add(new THREE.TorusGeometry(ar - 0.01, suvish || spec.body === 'boxy' || spec.body === 'pickup' ? 0.05 : 0.03, 5, 18, Math.PI - 2 * a0), MAT.black, mx(s * (W / 2 - 0.03), cy, za, 0, Math.PI / 2, a0));
    }
    // 루프레일 (SUV · 승합)
    if (suvish && spec.body !== 'cuvf') M.add(GEO.box, MAT.black, mx(s * (W * 0.415 - 0.06), roofAt((cz[1] + cz[2]) / 2) + 0.012, (cz[1] + cz[2]) / 2 - 0.03, 0, 0, 0, 0.04, 0.035, roofLen * 0.82));
  }
  if (!lod && spec.body !== 'roadster' && spec.body !== 'cyber') M.add(GEO.box, MAT.black, mx(0, roofAt(cz[1] + 0.2) + 0.045, cz[1] + 0.2, -0.25, 0, 0, 0.035, 0.05, 0.16)); // 샤크핀 안테나
  // 픽업 짐칸: 옆 벽 · 뒷문 · 검은 바닥 라이너 · 롤바
  if (P.bed) {
    const bz0 = -L / 2 + 0.06, bz1 = toX(P.bed) - 0.04, by = 0.62 * H, bl = bz1 - bz0;
    M.add(GEO.box, MAT.black, mx(0, by + 0.005, (bz0 + bz1) / 2, 0, 0, 0, W - 0.34, 0.02, bl - 0.1));
    for (const s of [1, -1]) M.add(GEO.box, paint, mx(s * (W / 2 - 0.1), by + 0.14, (bz0 + bz1) / 2, 0, 0, 0, 0.12, 0.28, bl));
    M.add(GEO.box, paint, mx(0, by + 0.14, bz0 + 0.04, 0, 0, 0, W - 0.2, 0.28, 0.08));
    M.add(GEO.box, paint, mx(0, by + 0.14, bz1 - 0.02, 0, 0, 0, W - 0.2, 0.28, 0.06));
    if (!lod) {
      for (const s of [1, -1]) M.add(GEO.box, MAT.trim, mx(s * (W / 2 - 0.16), by + 0.42, bz1 - 0.15, 0, 0, 0, 0.06, 0.32, 0.06));
      M.add(GEO.box, MAT.trim, mx(0, by + 0.58, bz1 - 0.15, 0, 0, 0, W - 0.3, 0.06, 0.06));
      M.add(GEO.box, MAT.chrome, mx(0, by + 0.1, bz0 - 0.01, 0, 0, 0, 0.3, 0.04, 0.01));
    }
  }
  // 엣지트럭: 짐칸 덮개(지붕 뒤쪽)와 보닛(앞유리 앞쪽)은 유리가 아니라 철판
  if (spec.body === 'cyber') {
    for (const s2 of [1, -1]) M.add(GEO.box, MAT.black, mx(s2 * (W / 2 - 0.02), r + 0.32, 0, 0, 0, 0, 0.05, 0.12, L - 0.4)); // 각진 휠 아치 띠
  }

  // ===== 앞 얼굴 =====
  const lights = opts.lights || obj.lights || lightMats(lod);
  obj.lights = lights;
  const hoodY = P.hood * H;
  const yT = sF.yt, hF = yT - yb, tall = hF > 0.6; // yT: 보닛 앞 끝 높이
  const lampH = tall ? 0.1 : 0.085, hl1 = yT - 0.05, hl0 = hl1 - lampH; // 전조등 띠 (아래 · 위)
  const hy = (hl0 + hl1) / 2;
  const face = spec.body === 'cyber' ? 'none' : spec.brand === 'volta' ? 'clean' : spec.brand === 'zenith' ? 'crest' : spec.brand === 'bayern' ? 'twin' : spec.brand === 'stern' ? 'wide'
    : spec.brand === 'sora' ? 'tiger' : spec.brand === 'hanbit' ? (suvish || spec.body === 'boxy' ? 'std' : 'bar') : 'std';
  const drl = lod ? 0.04 : 0.028; // 주간주행등 띠 두께
  let indF = [hl0 + 0.004, hl0 + 0.028, 0.36 * W]; // 앞 깜빡이: [아래, 위, 시작 x]
  if (face !== 'none') {
    // 범퍼 아래: 검은 립 · 아래 흡기구 · 양옆 에어커튼
    const li0 = yb + 0.07, li1 = yb + (tall ? 0.25 : 0.18);
    slab(MAT.trim, 1, -0.45 * W, 0.45 * W, yb - 0.01, yb + 0.05, 0.012);
    slab(MAT.black, 1, -0.3 * W, 0.3 * W, li0, li1, 0.014);
    if (!lod && face !== 'bar' && face !== 'crest') for (const s of [1, -1]) slab(MAT.black, 1, s > 0 ? 0.355 * W : -0.405 * W, s > 0 ? 0.405 * W : -0.355 * W, li0 + 0.01, li1 + 0.02, 0.014);
  }
  if (face === 'std') {
    // 가운데 넓은 그릴 + 양옆 가는 전조등 (위에 주간주행등 한 줄)
    const xg = 0.25 * W;
    if (!spec.ev) { slab(MAT.black, 1, -xg, xg, hl0 - 0.09, hl1, 0.016); if (!lod) slab(MAT.chrome, 1, -xg, xg, hl1 - 0.004, hl1 + 0.012, 0.02); }
    else slab(MAT.black, 1, -xg, xg, hl1 - 0.03, hl1 - 0.006, 0.014);
    wrap2(MAT.black, 1, hl0, hl1, xg + 0.02, 0.22);
    wrap2(lights.head, 1, hl1 - drl - 0.006, hl1 - 0.006, xg + 0.04, 0.2, LIFT * 1.7);
    if (!lod) for (const s of [1, -1]) for (const k of [0, 1]) { const x = xg + 0.07 + k * 0.085; slab(lights.head, 1, s > 0 ? x : -x - 0.055, s > 0 ? x + 0.055 : -x, hl0 + 0.01, hl0 + 0.042, 0.024); }
  } else if (face === 'bar') {
    // 보닛 끝을 가로지르는 한 줄 주간주행등 + 그 아래 넓은 그릴 속에 숨은 전조등
    const xe = secHalf(sF, yT - 0.03);
    slab(MAT.black, 1, -xe + 0.03, xe - 0.03, yT - 0.026 - drl, yT - 0.01, 0.012);
    wrap2(MAT.black, 1, yT - 0.026 - drl, yT - 0.01, xe - 0.07, 0.18);
    slab(lights.head, 1, -xe + 0.04, xe - 0.04, yT - 0.018 - drl, yT - 0.018, 0.018);
    wrap2(lights.head, 1, yT - 0.018 - drl, yT - 0.018, xe - 0.06, 0.16, LIFT * 1.5);
    // 그 아래 T 자 모양 검은 띠: 가운데는 깊은 그릴, 양 끝에는 납작한 전조등
    const g1 = yT - 0.085, g0 = g1 - (tall ? 0.2 : 0.15), xg = 0.25 * W;
    slab(MAT.black, 1, -0.41 * W, 0.41 * W, g1 - 0.07, g1, 0.014);
    if (!spec.ev) slab(MAT.black, 1, -xg, xg, g0, g1, 0.016);
    for (const s of [1, -1]) slab(lights.head, 1, s > 0 ? 0.285 * W : -0.385 * W, s > 0 ? 0.385 * W : -0.285 * W, g1 - 0.054, g1 - 0.016, 0.022);
    indF = [g1 - 0.014, g1 - 0.002, 0.3 * W];
  } else if (face === 'tiger') {
    // 가늘고 넓은 그릴 + 모서리에 세로로 선 전조등
    const xg = 0.25 * W;
    if (!spec.ev) { slab(MAT.black, 1, -xg, xg, hl0 + 0.012, hl1 - 0.004, 0.016); if (!lod) { slab(MAT.chrome, 1, -xg, xg, hl1 - 0.008, hl1 + 0.004, 0.02); slab(MAT.chrome, 1, -xg, xg, hl0 + 0.004, hl0 + 0.016, 0.02); } }
    wrap2(MAT.black, 1, hl0 - 0.07, hl1, xg + 0.03, 0.14);
    for (const s of [1, -1]) { const xo = secHalf(sF, hl0) - 0.03; slab(lights.head, 1, s > 0 ? xo - 0.035 : -xo, s > 0 ? xo : -xo + 0.035, hl0 - 0.055, hl1 - 0.012, 0.026); }
    wrap2(lights.head, 1, hl1 - drl - 0.004, hl1 - 0.004, xg + 0.05, 0.12, LIFT * 1.7);
    indF = [hl0 - 0.066, hl0 - 0.044, xg + 0.05];
  } else if (face === 'crest') {
    // 방패 모양 큰 그릴 + 두 줄 전조등이 옆구리까지
    const xg = 0.17 * W, g0 = yb + 0.14, g1 = yT - 0.04;
    slab(MAT.chrome, 1, -xg, xg, g0, g1, 0.014);
    slab(MAT.black, 1, -xg + 0.018, xg - 0.018, g0 + 0.018, g1 - 0.018, 0.022);
    wrap2(MAT.black, 1, yT - 0.15, yT - 0.045, xg + 0.03, 0.36);
    wrap2(lights.head, 1, yT - 0.082, yT - 0.058, xg + 0.045, 0.34, LIFT * 1.7);
    wrap2(lights.head, 1, yT - 0.136, yT - 0.112, xg + 0.045, 0.3, LIFT * 1.7);
    indF = [yT - 0.108, yT - 0.086, 0.36 * W];
  } else if (face === 'twin') {
    // 가운데 두 칸 그릴 + 가는 전조등
    for (const s of [1, -1]) {
      if (!lod) slab(MAT.chrome, 1, s > 0 ? 0.012 : -0.155 * W - 0.012, s > 0 ? 0.155 * W + 0.012 : -0.012, hl0 - 0.072, hl1 + 0.012, 0.014);
      slab(MAT.black, 1, s > 0 ? 0.024 : -0.155 * W, s > 0 ? 0.155 * W : -0.024, hl0 - 0.06, hl1, 0.02);
    }
    wrap2(MAT.black, 1, hl0, hl1, 0.2 * W, 0.2);
    for (const s of [1, -1]) for (const k of [0, 1]) { const x = 0.2 * W + 0.03 + k * 0.1; slab(lights.head, 1, s > 0 ? x : -x - 0.07, s > 0 ? x + 0.07 : -x, hl0 + 0.02, hl1 - 0.014, 0.024); }
    indF = [hl0 + 0.002, hl0 + 0.018, 0.34 * W];
  } else if (face === 'wide') {
    // 넓은 그릴에 굵은 가로 줄 하나
    const xg = 0.2 * W, gm = (hl0 - 0.08 + hl1) / 2;
    slab(MAT.black, 1, -xg, xg, hl0 - 0.08, hl1, 0.016);
    slab(MAT.chrome, 1, -xg, xg, gm - 0.014, gm + 0.014, 0.022);
    wrap2(MAT.black, 1, hl0, hl1, xg + 0.025, 0.22);
    wrap2(lights.head, 1, hl1 - drl - 0.006, hl1 - 0.006, xg + 0.045, 0.2, LIFT * 1.7);
    if (!lod) for (const s of [1, -1]) { const x = xg + 0.08; slab(lights.head, 1, s > 0 ? x : -x - 0.07, s > 0 ? x + 0.07 : -x, hl0 + 0.01, hl0 + 0.044, 0.024); }
  } else if (face === 'clean') {
    // 그릴 없이 매끈한 앞 + 가는 전조등
    wrap2(MAT.black, 1, hl0 + 0.02, hl1, 0.23 * W, 0.24);
    wrap2(lights.head, 1, hl1 - drl - 0.006, hl1 - 0.006, 0.25 * W, 0.22, LIFT * 1.7);
    if (spec.body === 'cuvf') slab(lights.head, 1, -0.25 * W, 0.25 * W, hl1 - drl - 0.006, hl1 - 0.006, 0.018);
    indF = [hl0 + 0.024, hl0 + 0.044, 0.34 * W];
  }
  if (face !== 'none') { wrap(lights.indL, 1, 1, indF[0], indF[1], indF[2], 0.1, LIFT * 2); wrap(lights.indR, 1, -1, indF[0], indF[1], indF[2], 0.1, LIFT * 2); }
  else {
    // 엣지트럭: 앞을 가로지르는 가는 라이트 바 하나 + 아래 검은 범퍼
    slab(MAT.black, 1, -W / 2, W / 2, yT - 0.062, yT - 0.012, 0.01);
    slab(lights.head, 1, -W / 2, W / 2, yT - 0.05, yT - 0.024, 0.018);
    slab(MAT.black, 1, -W / 2, W / 2, yb - 0.01, yb + 0.26, 0.014);
    slab(lights.indL, 1, W / 2 - 0.34, W / 2 - 0.12, yT - 0.085, yT - 0.06, 0.016); slab(lights.indR, 1, -(W / 2 - 0.12), -(W / 2 - 0.34), yT - 0.085, yT - 0.06, 0.016);
  }

  // ===== 뒷모습 =====
  const ty = P.trunk * H - 0.1;
  const yR = sR.yt, tl1 = yR - 0.04, tl0 = tl1 - (tall ? 0.13 : 0.1); // 미등 띠
  const xt = 0.25 * W;
  const tailBar = spec.ev || spec.brand === 'hanbit' || spec.brand === 'zenith' || spec.brand === 'sora';
  if (face !== 'none') {
    if (face === 'crest') { wrap2(MAT.black, -1, tl0 - 0.01, tl1 + 0.005, xt - 0.02, 0.32); wrap2(lights.tail, -1, tl1 - 0.032, tl1 - 0.004, xt, 0.3, LIFT * 1.7); wrap2(lights.tail, -1, tl0 + 0.03, tl0 + 0.058, xt, 0.26, LIFT * 1.7); }
    else { const bk = face === 'tiger' ? 0.3 : 0.22; wrap2(MAT.black, -1, tl0 - 0.018, tl1 + 0.018, xt - 0.025, bk + 0.025); wrap2(lights.tail, -1, tl0 + 0.03, tl1, xt, bk, LIFT * 1.7); }
    if (tailBar) { slab(MAT.black, -1, -xt, xt, tl1 - 0.052, tl1 + 0.004, 0.012); slab(lights.tail, -1, -xt - 0.01, xt + 0.01, tl1 - 0.04, tl1 - 0.008, 0.02); }
    wrap(lights.indL, -1, 1, tl0, tl0 + 0.026, 0.33 * W, 0.12, LIFT * 1.7); wrap(lights.indR, -1, -1, tl0, tl0 + 0.026, 0.33 * W, 0.12, LIFT * 1.7);
    slab(lights.rev, -1, xt, xt + 0.1, tl0, tl0 + 0.026, 0.022);
  } else {
    slab(lights.tail, -1, -W / 2, W / 2, yR - 0.055, yR - 0.022, 0.014); // 뒤 라이트 바
    slab(lights.indL, -1, W / 2 - 0.34, W / 2 - 0.12, yR - 0.09, yR - 0.064, 0.016); slab(lights.indR, -1, -(W / 2 - 0.12), -(W / 2 - 0.34), yR - 0.09, yR - 0.064, 0.016);
    slab(lights.rev, -1, 0.2, 0.32, yR - 0.09, yR - 0.064, 0.016);
  }
  // 번호판 자리 · 뒷범퍼 아래 검은 디퓨저 · 반사판 · 배기구
  slab(MAT.black, -1, -0.31, 0.31, ty - 0.375, ty - 0.225, 0.012);
  slab(MAT.trim, -1, -0.45 * W, 0.45 * W, yb - 0.01, yb + 0.05, 0.012);
  slab(MAT.trim, -1, -0.34 * W, 0.34 * W, yb + 0.05, yb + (tall ? 0.22 : 0.16), 0.014);
  if (!lod) {
    for (const s of [1, -1]) slab(lights.tail, -1, s > 0 ? 0.36 * W : -0.43 * W, s > 0 ? 0.43 * W : -0.36 * W, yb + 0.2, yb + 0.232, 0.014);
    if (!spec.ev) for (const s of [1, -1]) slab(MAT.chrome, -1, s > 0 ? 0.2 * W : -0.2 * W - 0.13, s > 0 ? 0.2 * W + 0.13 : -0.2 * W, yb + 0.075, yb + 0.125, 0.024);
  }

  if (sharp) cab[3] = [toX(0.74) + 0.12, cab[3][1]]; // 각진 트럭: 앞유리가 한참 뒤에서 시작 → 운전석 · 거울도 그 자리에 맞춤
  // 사이드미러
  const mz = cab[3][0] - 0.12, myy = cab[3][1] + 0.1;
  for (const s of [1, -1]) {
    M.add(GEO.box, MAT.black, mx(s * (W / 2 + 0.0), myy - 0.045, mz, 0, 0, 0, 0.1, 0.03, 0.05));
    M.add(GEO.box, paint, mx(s * (W / 2 + 0.085), myy + 0.01, mz, 0, s * 0.18, 0, 0.17, 0.11, 0.075));
    M.add(GEO.box, s > 0 ? lights.indL : lights.indR, mx(s * (W / 2 + 0.085), myy - 0.035, mz + 0.04, 0, s * 0.18, 0, 0.13, 0.018, 0.01));
  }

  // 실내
  const dashZ = cab[3][0] - 0.38;
  const wheelZ = dashZ - 0.38;
  const seatZ = wheelZ - 0.62;
  // 차체 윗면(베벨 포함)이 허리선보다 살짝 높아서, 실내 부품 높이를 그 위로 맞춤
  const topY = belt + 0.06;
  const cY = Math.max(hoodY, topY - 0.12);
  let CB = !lod && CABIN[cabinOf(spec.id)];
  // 산 차에서 고른 시트(가죽 종류 · 색)를 실내에 반영
  if (!lod && opts.interior && opts.interior.color) {
    const SC = { black: 0x1e1e20, gray: 0x7d8085, beige: 0xcdb894, brown: 0x6b4a35, white: 0xe9e5dd, red: 0x7f2f26, navy: 0x27324a }[opts.interior.color];
    const own = { pleosR: ['red', 'brown'], pleosB: ['beige', 'brown', 'white'] }[cabinOf(spec.id)]; // 대시보드까지 색이 있는 실내: 다른 시트 색을 고르면 대시보드 · 운전대도 짙은 색으로
    if (CB && own && !own.includes(opts.interior.color)) CB = { ...CB, dash: 0x26272a, top: 0x18191b, door: 0x2a2b2e, band: 0x6a6e73, rim: 0x1a1a1c, pad: 0x1a1a1c };
    if (SC !== undefined) CB = { ...(CB || { dash: 0x2a2b2e, top: 0x18191b, door: 0x2a2b2e, band: 0x55595e, amb: null, rim: 0x1a1a1c, pad: 0x1a1a1c, wheel: 'std', layout: 'std' }), seat: SC, quilt: opts.interior.seat === 'quilt' || (CB && CB.quilt && opts.interior.seat === 'nappa') };
  }
  if (!lod) {
    const mDash = CB ? cabMat(CB.dash) : MAT.interior, mTop = CB ? cabMat(CB.top) : MAT.black, mSeat = CB ? cabMat(CB.seat, { quilt: CB.quilt }) : MAT.seat;
    M.add(GEO.box, CB ? mTop : mDash, mx(0, cY + 0.02, dashZ, 0, 0, 0, W * 0.82, 0.18, 0.42));
    if (CB) M.add(GEO.box, mDash, mx(0, cY - 0.16, dashZ - 0.08, 0, 0, 0, W * 0.82, 0.2, 0.3)); // 무릎 쪽 아래 대시 (밝은 색 실내는 여기가 흰색 · 베이지)
    // 실내 덮개: 차체 윗면(허리선)이 실내에서 하얗게 보이지 않게 어두운 내장재로 덮음 (문 안쪽 · 대시보드 윗면)
    M.add(GEO.box, CB ? cabMat(CB.door) : MAT.interior, mx(0, topY + 0.004, (cab[0][0] - 0.05 + dashZ) / 2, 0, 0, 0, W - 0.1, 0.012, dashZ - cab[0][0] + 0.05));
    // 대시보드 윗판 (앞유리 아래를 가려 실제 차처럼)
    M.add(GEO.box, mTop, mx(0, cY + 0.12, dashZ + 0.06, -0.08, 0, 0, W * 0.9, 0.07, 0.5));
    const lay = CB ? CB.layout : 'std';
    if (CB) {
      // 대시 앞면 띠 (나무 · 금속 · 카본 느낌) + 문짝 안쪽 판 + 무드등
      M.add(GEO.box, cabMat(CB.band), mx(0, cY + 0.035, dashZ - 0.215, 0, 0, 0, W * 0.8, 0.045, 0.012));
      for (const sx of [1, -1]) {
        M.add(GEO.box, cabMat(CB.door), mx(sx * (W / 2 - 0.08), (yb + topY) / 2 + 0.05, (seatZ + dashZ) / 2 - 0.1, 0, 0, 0, 0.04, topY - yb - 0.1, dashZ - seatZ + 0.9));
        M.add(GEO.box, cabMat(CB.band), mx(sx * (W / 2 - 0.105), topY - 0.12, (seatZ + dashZ) / 2 - 0.1, 0, 0, 0, 0.012, 0.02, dashZ - seatZ + 0.7));
        if (CB.speakers) M.add(GEO.cyl8, cabMat(0x8f8370), mx(sx * (W / 2 - 0.105), yb + 0.42, dashZ - 0.45, 0, 0, Math.PI / 2, 0.11, 0.012, 0.11));
      }
      if (CB.amb) {
        const am = cabMat(CB.amb, { basic: true });
        M.add(GEO.box, am, mx(0, cY + 0.065, dashZ - 0.222, 0, 0, 0, W * 0.78, 0.008, 0.006));
        for (const sx of [1, -1]) M.add(GEO.box, am, mx(sx * (W / 2 - 0.108), topY - 0.15, (seatZ + dashZ) / 2 - 0.1, 0, 0, 0, 0.006, 0.008, dashZ - seatZ + 0.6));
      }
      // (화면 받침판 · 계기판 집은 아래 '계기판'에서 화면 자리에 맞춰 붙여요)
    }
    for (const s of [1, -1]) {
      M.add(GEO.box, mSeat, mx(s * W * 0.22, yb + 0.33, seatZ, 0, 0, 0, 0.5, 0.12, 0.5));
      { const sh = Math.min(0.65, H * 0.95 - 0.2 - yb - 0.38); M.add(GEO.box, mSeat, mx(s * W * 0.22, yb + 0.375 + sh / 2, seatZ - 0.27, -0.15, 0, 0, 0.5, sh, 0.12)); }
      if (CB) M.add(GEO.box, mSeat, mx(s * W * 0.22, Math.min(yb + 1.08, H * 0.95 - 0.14), seatZ - 0.31, -0.15, 0, 0, 0.28, 0.16, 0.1)); // 머리받침 (낮은 차는 지붕 아래로)
    }
    if (L > 4) M.add(GEO.box, mSeat, mx(0, yb + 0.36, seatZ - 0.95, 0, 0, 0, W * 0.74, 0.14, 0.5));
    M.add(GEO.box, CB ? cabMat(CB.dash) : MAT.interior, mx(0, yb + 0.25, seatZ + 0.1, 0, 0, 0, 0.22, 0.25, 0.9)); // 센터콘솔
    if (CB && (CB.wheel === 'zen2' || CB.wheel === 'zen4')) M.add(GEO.sphere || GEO.cyl8, MAT.chrome || MAT.black, mx(0, yb + 0.4, seatZ + 0.35, 0, 0, 0, 0.05, 0.05, 0.05)); // 크리스탈 변속 다이얼
  }
  M.build(body, { cast: true });

  // 운전대 (애니메이션)
  if (!lod) {
    const wt = CB ? CB.wheel : 'std', mRim = CB ? cabMat(CB.rim) : MAT.black, mPad = CB ? cabMat(CB.pad) : MAT.black, mCh = MAT.chrome || MAT.black;
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.19, wt === 'bay' ? 0.031 : 0.025, 10, 32), mRim);
    if (wt === 'pleos') sw.scale.set(1.05, 0.9, 1); // 아래위가 살짝 납작한 운전대
    const swg = new THREE.Group();
    swg.position.set(W * 0.22, cY - 0.03, wheelZ - 0.02);
    swg.rotation.x = 0.45; // 위쪽 테가 앞유리 쪽으로 (실제 운전대) · 계기판이 테 위로 다 보이게 낮게
    swg.add(sw);
    // 에어백 패드 + 스포크 (운전대와 같이 돌아요) — 차종마다 모양이 달라요
    const part = (m, sx, sy, sz, x, y, z = 0, rz = 0) => { const o = new THREE.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.z = rz; sw.add(o); return o; };
    if (wt === 'std') {
      part(MAT.black, 0.13, 0.1, 0.05, 0, -0.01);
      for (const [x, y, rz, w] of [[-0.11, -0.02, 0.12, 0.15], [0.11, -0.02, -0.12, 0.15], [0, -0.11, 0, 0.04]]) part(MAT.black, w, x === 0 ? 0.13 : 0.035, 0.03, x, y, 0, rz);
    } else if (wt === 'bay') { // 굵은 테 · 아래 V 스포크 · 납작한 아래쪽
      part(mPad, 0.12, 0.09, 0.05, 0, 0); part(mRim, 0.14, 0.03, 0.03, -0.11, 0.0); part(mRim, 0.14, 0.03, 0.03, 0.11, 0.0);
      part(mCh, 0.02, 0.12, 0.025, -0.04, -0.1, 0, -0.35); part(mCh, 0.02, 0.12, 0.025, 0.04, -0.1, 0, 0.35); part(mRim, 0.16, 0.05, 0.05, 0, -0.18);
    } else if (wt === 'zen2' || wt === 'ring1') { // 가로 두 스포크 + 넓은 패드 (GN7 은 가로 한 줄)
      part(mPad, wt === 'ring1' ? 0.16 : 0.15, wt === 'ring1' ? 0.12 : 0.11, 0.055, 0, -0.005);
      part(wt === 'ring1' ? mCh : mPad, 0.36, wt === 'ring1' ? 0.022 : 0.04, 0.03, 0, -0.02);
      if (wt === 'zen2') part(mCh, 0.06, 0.01, 0.01, 0, -0.12);
    } else if (wt === 'zen4') { // 4스포크
      part(mPad, 0.13, 0.1, 0.05, 0, -0.01);
      for (const [x, y, rz] of [[-0.11, 0, 0], [0.11, 0, 0], [-0.05, -0.11, -0.5], [0.05, -0.11, 0.5]]) part(MAT.black, x && !y ? 0.15 : 0.03, x && !y ? 0.035 : 0.13, 0.03, x, y, 0, rz);
    } else if (wt === 'pleos') { // 둥근 네모 패드 + 가로 막대 스포크 (점 4개 엠블럼 대신 무늬 없음)
      part(mPad, 0.15, 0.12, 0.06, 0, 0); part(mRim, 0.37, 0.035, 0.035, 0, -0.035); part(mCh, 0.05, 0.008, 0.012, 0, -0.08, 0.03);
    }
    if (wt === 'std') { const emb = new THREE.Mesh(GEO.cyl8, mCh); emb.scale.set(0.02, 0.006, 0.02); emb.rotation.x = Math.PI / 2; emb.position.set(0, -0.005, 0.03); sw.add(emb); }
    body.add(swg);
    obj.steeringWheel = sw;
    // 계기판
    const lay = CB ? CB.layout : 'std';
    // 계기판 디자인: 산 사람이 고른 것 → 없으면 차종 기본 (브랜드 색)
    const CLU = opts.cluster || {};
    const BRAND_ACC = { bayern: '#4aa3ff', zenith: '#e0b25a', stern: '#e8eef2', sora: '#ff5a4a', hanbit: '#36d1c4', volta: '#e8e8e8' };
    const cStyle = CLU.style && CLU.style !== 'auto' ? CLU.style : spec.cluDefault ? spec.cluDefault : lay === 'slim' ? 'slim' : CB && CB.analog ? 'analog' : spec.brand === 'sora' || spec.brand === 'hanbit' ? 'duo' : 'digital'; // 기아 · 현대(띠 화면 차 빼고): 두 고리 + 가운데 주행 정보
    const cAcc = CLU.color && CLU.color !== 'auto' ? CLU.color : spec.cluAcc || BRAND_ACC[spec.brand] || '#36d1c4';
    const dash = makeDash(false, cStyle === 'analog', cStyle === 'slim', cStyle === 'duo' && (!CLU.color || CLU.color === 'auto') ? (spec.brand === 'sora' ? '#4f8dff' : '#3fa9f5') : cAcc, cStyle === 'duo');
    const dm = new THREE.Mesh(GEO.plane, dash.mat);
    const cs = new THREE.Mesh(GEO.plane, centerScreenMat());
    // 화면은 모두 운전자 눈 쪽으로 살짝 누워 있어요 ('YXZ' 에서 x 가 음수 = 위를 봄)
    const put = (m, w, h, x, y, z, tilt, yaw = 0) => { m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.set(-tilt, Math.PI + yaw, 0, 'YXZ'); };
    // 실내는 허리선(cY+0.12쯤) 아래가 차체에 가려 안 보이므로, 화면 아래 끝이 그 위에 오게 놓아요
    put(dm, 0.42, 0.21, W * 0.22, cY + 0.24, dashZ - 0.2, 0.22); // 대시 앞쪽 · 눈보다 한참 아래 → 앞길이 넓게 보이고, 운전대 테 위로 계기판이 다 보임
    const csX = (w) => Math.min(0, W * 0.22 - 0.31 - w / 2); // 가운데 화면은 계기판 집과 겹치지 않게 조수석 쪽으로 살짝
    put(cs, 0.3, 0.17, csX(0.3), cY + 0.21, dashZ - 0.06, 0.18);
    if (lay === 'curved') { // 계기판과 가운데 화면이 한 장으로 이어지고, 가운데 화면은 운전석 쪽으로 꺾여 있음
      put(dm, 0.4, 0.18, W * 0.24, cY + 0.23, dashZ - 0.125, 0.2);
      put(cs, 0.42, 0.18, W * 0.24 - 0.2 - 0.207, cY + 0.23, dashZ - 0.183, 0.2, -0.28);
    } else if (lay === 'pano') { // 계기판~가운데까지 일자로 이어진 긴 화면
      put(dm, 0.42, 0.17, W * 0.24, cY + 0.225, dashZ - 0.125, 0.2);
      put(cs, 0.44, 0.17, W * 0.24 - 0.21 - 0.225, cY + 0.225, dashZ - 0.125, 0.2);
    } else if (lay === 'float') { // 대시 위로 솟은 가운데 화면
      put(cs, 0.3, 0.16, csX(0.3), cY + 0.3, dashZ - 0.04, 0.18);
    } else if (lay === 'tablet') { // 가운데 큰 태블릿 화면
      put(cs, 0.38, 0.23, csX(0.38), cY + 0.27, dashZ - 0.13, 0.3);
    } else if (lay === 'slim') { // 운전대 앞 얇은 띠 화면 + 가운데 큰 태블릿 화면 (16:9)
      put(dm, 0.38, 0.065, W * 0.22, cY + 0.19, dashZ - 0.02, 0.3);
      put(cs, 0.44, 0.25, 0, cY + 0.268, dashZ - 0.07, 0.16);
    }
    // 받침판 · 계기판 집 (화면이 허공에 떠 보이지 않게): 화면마다 뒤에 검은 판, 두 눈 계기판 차는 대시에서 솟은 집 + 챙
    {
      const M2 = new Merger(), mTop2 = CB ? cabMat(CB.top) : MAT.black;
      const plate = (m, pad = 0.03) => behindScreen(M2, m, GEO.box, MAT.black, -0.013, m.scale.x + pad, m.scale.y + pad, 0.022);
      if (lay === 'std' || lay === 'float' || lay === 'tablet') {
        const pod = podGeo('round', 0.5, 0.27, 0.44, 0.228, 0.16, 0.047);
        plate(dm, 0.016);
        behindScreen(M2, dm, pod.body, mTop2, -0.012, 1, 1, 1, true);
        behindScreen(M2, dm, pod.lip, mTop2, 0.035, 1, 1, 1, true);
      } else plate(dm, lay === 'slim' ? 0.02 : 0.03);
      plate(cs);
      // 가운데 화면 목 (대시에 꽂힌 받침): 솟은 화면 · 태블릿
      if (lay === 'float' || lay === 'tablet' || lay === 'std') M2.add(GEO.box, MAT.black, mx(cs.position.x, cY + 0.14, cs.position.z + 0.03, 0.2, 0, 0, 0.12, lay === 'std' ? 0.06 : 0.16, 0.03));
      M2.build(body);
    }
    body.add(dm);
    obj.dash = dash; obj.dashMesh = dm;
    body.add(cs);
    obj.cabin = CB ? cabinOf(spec.id) : null;
    obj.huMesh = cs; obj.cockpit = { cY, dashZ, W };
  }

  // 번호판
  const plateKind = spec.ev ? 'ev' : 'car';
  const pm = plateMat(opts.plate || randomPlate('car'), plateKind);
  const pfy = Math.max(yb + 0.16, 0.36); warp(0, pfy, L / 2, _p); const pfz = _p[2] + 0.036;
  warp(0, ty - 0.3, -L / 2, _p); const prz = _p[2] - 0.03;
  if (lod) {
    // 길 위 차: 앞 · 뒤 번호판을 한 덩어리로 (그리기 횟수 2 → 1)
    const ga = GEO.plane.clone().applyMatrix4(mx(0, pfy, pfz, 0, 0, 0, 0.52, 0.11, 1)), gb = GEO.plane.clone().applyMatrix4(mx(0, ty - 0.3, prz, 0, Math.PI, 0, 0.52, 0.11, 1));
    const pg = mergeGeometries([ga, gb], false); ga.dispose(); gb.dispose();
    const pl = new THREE.Mesh(pg, pm); body.add(pl); obj.plates = [pl];
  } else {
    const pf = new THREE.Mesh(GEO.plane, pm); pf.scale.set(0.52, 0.11, 1); pf.position.set(0, pfy, pfz); body.add(pf);
    const pr = new THREE.Mesh(GEO.plane, pm); pr.scale.set(0.52, 0.11, 1); pr.position.set(0, ty - 0.3, prz); pr.rotation.y = Math.PI; body.add(pr);
    obj.plates = [pf, pr];
  }

  addWheels(obj, group, [
    { x: W / 2 - 0.16, z: zF, front: true }, { x: -(W / 2 - 0.16), z: zF, front: true },
    { x: W / 2 - 0.16, z: zR }, { x: -(W / 2 - 0.16), z: zR },
  ], r, 0.24, opts.wheel || 'std', lod);

  obj.wb = wb;
  obj.driverEye = new THREE.Vector3(W * 0.22, cY + 0.47, seatZ + 0.02);
  obj.defaultPitch = 0; // 계기판이 화면 아래쪽에 오고 앞길 · 지평선이 화면 가운데쯤에 오게
  obj.interiorEye = new THREE.Vector3(-W * 0.2, cY + 0.48, seatZ - 0.95);
  obj.mirrorPos = [new THREE.Vector3(W / 2 + 0.1, myy, mz), new THREE.Vector3(-W / 2 - 0.1, myy, mz)];
  obj.headPos = [new THREE.Vector3(0.5, hy, L / 2), new THREE.Vector3(-0.5, hy, L / 2)];
  obj.roofTop = [roofAt(cz[2] - 0.35) + 0.02, cz[2] - 0.35]; // 지붕 앞쪽 (택시 표시등 자리): [높이, z]
  group.traverse((o) => { if (o.isMesh && o.material !== MAT.glass) o.castShadow = !lod; });
  if (lod && !opts.keepParts) flattenLod(obj, [lights.tail, lights.head], [], `${spec.id}|${opts.color || ''}|${opts.wheel || ''}|${opts.taxi ? 't' : ''}${opts.police ? 'p' : ''}${opts.school ? 's' : ''}`);
  return obj;
}

// ===== 버스 =====
function cut(g, x, y, w, h, r = 6, tint = 'rgba(14,22,28,0.55)') {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  roundRect(g, x, y, w, h, r); g.fill();
  g.restore();
  if (tint) { g.fillStyle = tint; roundRect(g, x, y, w, h, r); g.fill(); }
}

// 버스 앞/뒤 끝: 평면도에서 둥근 모서리 + 살짝 볼록한 면 + 위쪽 둥근 지붕 테두리를 한 장의 곡면으로
function busEnd(W, H, skirt, topY, cr, bulge, lean, wsBot, draw) {
  const hw = W / 2 - cr, capR = H - topY;
  const path = [];
  const NA = 10, NF = 22;
  for (let i = 0; i <= NA; i++) { const t = (i / NA) * Math.PI / 2; path.push({ x: -(hw + cr * Math.cos(t)), z: cr * Math.sin(t), nx: -Math.cos(t), nz: Math.sin(t) }); }
  for (let i = 1; i < NF; i++) { const x = -hw + (2 * hw * i) / NF; const dz = (-2 * bulge * x) / (hw * hw); const nl = Math.hypot(dz, 1); path.push({ x, z: cr + bulge * (1 - (x / hw) ** 2), nx: -dz / nl, nz: 1 / nl }); }
  for (let i = 0; i <= NA; i++) { const t = Math.PI / 2 - (i / NA) * Math.PI / 2; path.push({ x: hw + cr * Math.cos(t), z: cr * Math.sin(t), nx: Math.cos(t), nz: Math.sin(t) }); }
  let tot = 0; path[0].s = 0;
  for (let i = 1; i < path.length; i++) { tot += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z); path[i].s = tot; }
  const fw = (p) => clamp(p.z / (cr + bulge), 0, 1);
  const leanAt = (y, p) => -lean * smooth(wsBot, H, y) * fw(p) + (y < 0.62 ? 0.03 * fw(p) : 0);
  const rows = [];
  for (let y = skirt; y < topY - 0.01; y += 0.12) rows.push({ y, inset: 0 });
  rows.push({ y: topY, inset: 0 });
  for (let k = 1; k <= 6; k++) { const ph = (k / 6) * Math.PI / 2; rows.push({ y: topY + capR * Math.sin(ph), inset: capR * (1 - Math.cos(ph)) }); }
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < path.length; i++) {
    const p = path[i], rw = rows[j];
    const ln = leanAt(rw.y, p);
    pos.push(p.x - p.nx * rw.inset, rw.y, p.z - p.nz * rw.inset + ln);
    uv.push(p.s / tot, (rw.y - skirt) / (H - skirt));
  }
  const nP = path.length;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nP - 1; i++) {
    const a = j * nP + i, b = a + 1, c = a + nP, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const top = rows.length - 1, tl = rows[top];
  const sh = new THREE.Shape();
  path.forEach((p, i) => { const x = p.x - p.nx * tl.inset, z = p.z - p.nz * tl.inset + leanAt(tl.y, p); if (i === 0) sh.moveTo(x, -z); else sh.lineTo(x, -z); });
  sh.lineTo(path[0].x - path[0].nx * tl.inset, 0.01);
  const tg = new THREE.ShapeGeometry(sh); tg.rotateX(-Math.PI / 2); tg.translate(0, H, 0);
  const tex = canvasTex(Math.round(tot * 128), Math.round((H - skirt) * 128), (cg, cw, ch) => draw(cg, cw, ch, {
    tot, cr, W, H, X: (x) => {
      let best = 0, bd = 1e9; for (const p of path) { const d = Math.abs(p.x - x) + (p.z < cr * 0.5 ? 1 : 0); if (d < bd) { bd = d; best = p.s; } } return (best / tot) * cw;
    }, S: (s) => (s / tot) * cw, Y: (y) => ((H - y) / (H - skirt)) * ch,
  }));
  return {
    geo: g, top: tg, tex,
    surf: (x, y) => {
      const xx = clamp(x, -hw, hw);
      return cr + bulge * (1 - (xx / hw) ** 2) + leanAt(y, { z: cr + bulge }) + (Math.abs(x) > hw ? -(cr - Math.sqrt(Math.max(0, cr * cr - (Math.abs(x) - hw) ** 2))) : 0);
    },
  };
}

// 가상 광고 (실제 회사 · 상표 아님)
const BUS_ADS = [['🥛 빛고을 우유', '#2b7bd8', '#59b0ff', '아침마다 고소하게'], ['🎮 빛고을 게임방', '#7b3fe4', '#ff5fa2', '친구랑 한 번 더!'], ['📚 무등 학원', '#1f8a5b', '#58c98f', '꿈을 키우는 공부방'], ['🍗 바삭 치킨', '#e0632b', '#ffb03b', '오늘 저녁은 치킨!'], ['🦷 웃음 치과', '#00a0b0', '#7fe0e8', '건강한 이, 환한 웃음'], ['🚲 초록 자전거', '#2e7d32', '#9ccc65', '가까운 길은 자전거로']];
let adSeed = 0;
// ===== 버스 만들기 설정 → 이 버스만의 재질 (같은 색끼리는 재질을 나눠 써요) =====
const BMC = new Map();
function bcol(key, base, hex) {
  if (hex == null || hex === '') return base;
  const k = key + ':' + hex; let m = BMC.get(k);
  if (!m) { m = base.clone(); m.color.set(hex); if (key === 'light') { m.color.set('#ffffff'); m.emissive.set(hex); } BMC.set(k, m); }
  return m;
}
function busMats(C) {
  if (!C) return MAT;
  const sb = bcol('seat', MAT.seatBlue, C.seat);
  return { ...MAT, seatBlue: sb, seatOrange: C.prio === false ? sb : bcol('prio', MAT.seatOrange, C.prioC), seatPink: C.prio === false ? sb : MAT.seatPink, seat: bcol('dseat', MAT.seat, C.dseat), pole: bcol('pole', MAT.pole, C.pole), handle: bcol('handle', MAT.handle, C.handle), strap: bcol('strap', MAT.strap, C.strap), busFloor: bcol('floor', MAT.busFloor, C.floor), busCeil: bcol('ceil', MAT.busCeil, C.ceil), cabinLight: bcol('light', MAT.cabinLight, C.light), interior: bcol('dash', MAT.interior, C.dash) };
}
const DASH_SILVER = new THREE.MeshStandardMaterial({ color: 0xa4a9ae, roughness: 0.68, metalness: 0.05 }); // 버스 대시보드
const BUMP = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.62, metalness: 0.05 }); // 범퍼 플라스틱
const AMBER = new THREE.MeshStandardMaterial({ color: 0xff9a1f, emissive: 0x6b2c00, roughness: 0.4 }); // 버스 옆 주황 표시등
let HOOD_ARCH = null, HOOD_MAT = null;
// 🚌 계기판 집 (비너클): 계기판이 판때기처럼 떠 보이지 않게, 대시보드에서 솟은 두툼한 몸통 + 앞으로 나온 챙(테두리)
const POD = {};
function podGeo(kind, w = 0.83, h = 0.4, wi = 0.76, hi = 0.33, depth = 0.2, lipD = 0.075) {
  const key = [kind, w, h, wi, hi, depth, lipD].join(':');
  if (POD[key]) return POD[key];
  // 모서리가 둥근 네모 (위쪽 모서리를 더 둥글게) — w × h, 가운데가 원점
  const rr = (o, w2, h2, rt, rb) => { const x = w2 / 2, y = h2 / 2;
    o.moveTo(-x + rb, -y); o.lineTo(x - rb, -y); o.quadraticCurveTo(x, -y, x, -y + rb); o.lineTo(x, y - rt); o.quadraticCurveTo(x, y, x - rt, y);
    o.lineTo(-x + rt, y); o.quadraticCurveTo(-x, y, -x, y - rt); o.lineTo(-x, -y + rb); o.quadraticCurveTo(-x, -y, -x + rb, -y); return o; };
  const sq = kind === 'box', k = h / 0.4, rt = sq ? 0.025 * k : 0.13 * k, ri = sq ? 0.012 * k : 0.095 * k;
  const body = new THREE.ExtrudeGeometry(rr(new THREE.Shape(), w, h, rt, 0.02 * k), { depth, bevelEnabled: false, curveSegments: 6 });
  const ring = rr(new THREE.Shape(), w, h, rt, 0.02 * k); ring.holes.push(rr(new THREE.Path(), wi, hi, ri, 0.012 * k));
  const lip = new THREE.ExtrudeGeometry(ring, { depth: lipD, bevelEnabled: false, curveSegments: 6 });
  return (POD[key] = { body, lip });
}
// 화면(계기판 · 가운데 화면) 뒤 받침판 · 계기판 집을, 화면 메시의 자리 · 기울기에 그대로 맞춰 붙여요
const _m4a = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
function behindScreen(M, mesh, geo, mat, dz, sx = 1, sy = 1, sz = 1, flip = false) {
  mesh.updateMatrix();
  const m = new THREE.Matrix4().compose(mesh.position, mesh.quaternion, _one).multiply(_m4a.makeTranslation(0, 0, dz));
  if (flip) m.multiply(_m4a.makeRotationY(Math.PI));
  m.multiply(_m4a.makeScale(sx, sy, sz));
  M.add(geo, mat, m);
}
export function buildBus(spec, opts = {}) {
  const BC = opts.busCfg || null, MAT = busMats(BC);
  const L = spec.len, W = spec.wid, H = spec.hei, low = spec.low, lod = !!opts.lod;
  const country = spec.style === 'country';
  const coach = !!spec.coach, dd = !!spec.dd, trailer = !!opts.trailer; // trailer: 굴절버스 뒤칸 // 고속·공항 리무진 / 2층 버스
  const DK0 = 2.1, DK1 = 2.42; // 2층 버스: 1층 창 위 · 2층 창 아래
  const liv = BC && BC.liv ? { ...LIVERY_BY_ID.teal, ...BC.liv, id: 'custom' } : LIVERY_BY_ID[opts.livery || spec.livery] || LIVERY_BY_ID.teal;
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const obj = { group, body, wheels: [], spec, isBus: true, doors: [], wipers: [], mirrors: [] };
  const floorY = low ? 0.36 : country ? 0.75 : coach ? 1.25 : 0.98;
  const skirt = 0.3, topY = H - (coach ? 0.5 : 0.46), roofY = H - 0.32; // 지붕 모서리를 더 크게 둥글려서 각져 보이지 않게
  const r = country ? 0.4 : 0.5;
  const fo = country ? 1.45 : coach ? 2.45 : 2.55;
  const zF = L / 2 - fo, zR = zF - spec.wb;
  const crF = country ? 0.3 : 0.36, crR = 0.26;
  const doorW = country ? 0.85 : 1.2;
  const d0 = crF + 0.06;
  const fdC = L / 2 - d0 - doorW / 2;
  const mdC = country || coach || trailer ? null : zR + 1.85;
  const wTop = topY - 0.1;
  const wBot = low ? 1.12 : country ? 1.25 : coach ? 1.72 : 1.55;
  const wsBot = country ? 1.15 : coach ? 1.42 : spec.style === 'nd' ? 0.95 : spec.style === 'hb' ? (low ? 1.28 : 1.4) : 1.02; // 시내버스: 앞유리는 대시보드 높이까지만 (그 아래는 사진처럼 차체색 앞판 — 전에는 유리가 너무 아래까지 내려와 검은 대시보드가 비쳤어요)
  const M = new Merger();
  const pxm = 80;
  const dFloor = coach ? floorY - 0.5 : !low && !dd ? floorY - 0.42 : floorY; // 우등·리무진 · 고상버스: 운전석은 객석보다 낮아요 (안 그러면 눈이 앞유리 윗선에 걸려요)
  const sideL = L - crF - crR, sideZ = (crR - crF) / 2;

  // ---- 옆면 데칼 (유리창/문/휠하우스는 투명) ----
  const sideTex = (isRight) => canvasTex(Math.round(sideL * pxm), Math.round((topY - skirt) * pxm), (g, cw, ch) => {
    const X = (d) => (isRight ? (L - crR - d) * pxm : (d - crF) * pxm);
    const Y = (y) => (topY - y) * pxm;
    const rect = (da, db, y0, y1) => [Math.min(X(da), X(db)), Y(y1), Math.abs(X(db) - X(da)), Y(y0) - Y(y1)];
    if (liv.gj) {
      // 🚌 광주 시내버스 (사진 기준): 흰 차체, 앞머리는 노선색(위가 더 뒤까지 비스듬히), 뒤쪽 아래는 위가 앞으로 기운 사선 띠 두 줄
      g.fillStyle = '#f3f3ef'; g.fillRect(0, 0, cw, ch);
      const fa = Math.max(L * 0.36, 3.8), fb = Math.max(L * 0.25, 2.8);
      g.fillStyle = liv.main; g.beginPath(); g.moveTo(X(crF - 0.5), Y(topY + 0.1)); g.lineTo(X(fa), Y(topY + 0.1)); g.lineTo(X(fb), Y(skirt - 0.1)); g.lineTo(X(crF - 0.5), Y(skirt - 0.1)); g.closePath(); g.fill();
      const yt = wBot - 0.06, sl = (yt - skirt) * 0.7, s0 = L * 0.6;
      const band = (d0, d1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(X(d0), Y(yt)); g.lineTo(X(d1), Y(yt)); g.lineTo(X(d1 + sl), Y(skirt - 0.1)); g.lineTo(X(d0 + sl), Y(skirt - 0.1)); g.closePath(); g.fill(); };
      band(s0, s0 + 0.5, liv.s1); band(s0 + 0.5, s0 + 1.75, liv.s2);
      if (liv.rear) band(s0 + 1.75, L + 2, liv.rear); else band(s0 + 2.35, s0 + 2.85, liv.s1);
    } else {
    g.fillStyle = liv.mid; g.fillRect(0, 0, cw, ch);
    g.fillStyle = liv.top; g.fillRect(0, 0, cw, Y(wTop) + 2);
    g.fillStyle = liv.low;
    g.beginPath(); g.moveTo(X(crF), Y(0.62)); g.lineTo(X(L * 0.5), Y(0.62)); g.bezierCurveTo(X(L * 0.68), Y(0.62), X(L * 0.78), Y(wBot - 0.05), X(L * 0.9), Y(wBot - 0.05));
    g.lineTo(X(L - crR), Y(wBot - 0.05)); g.lineTo(X(L - crR), Y(skirt)); g.lineTo(X(crF), Y(skirt)); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(Math.min(X(crF), X(L * 0.5)), Y(0.64), Math.abs(X(L * 0.5) - X(crF)), 2);
    }
    g.fillStyle = '#111417'; g.fillRect(0, Y(wTop), cw, Y(wBot - 0.06) - Y(wTop));
    const mdFrom = mdC !== null ? L / 2 - mdC - doorW / 2 - 0.08 : 99, mdTo = mdC !== null ? L / 2 - mdC + doorW / 2 + 0.08 : 99;
    let d = isRight ? d0 + doorW + 0.1 : 1.6;
    while (d < L - crR - 0.3) {
      let seg = Math.min(1.42, L - crR - 0.25 - d);
      if (isRight && d < mdTo && d + seg > mdFrom) { if (d < mdFrom - 0.3) seg = mdFrom - d; else { d = mdTo; continue; } }
      if (seg < 0.35) { d += seg; continue; }
      const raised = low && L / 2 - (d + seg / 2) < (mdC ?? -99) - doorW / 2;
      cut(g, ...rect(d + 0.03, d + seg - 0.03, raised ? wBot + 0.22 : wBot, wTop - 0.04), 6, 'rgba(10,16,20,0.62)');
      d += seg;
    }
    if (dd) { // 2층 버스: 1층 창과 2층 창 사이 차체 띠
      g.fillStyle = liv.mid; g.fillRect(0, Y(DK1), cw, Y(DK0) - Y(DK1));
      g.fillStyle = liv.top; g.fillRect(0, Y(DK0 + 0.1), cw, Y(DK0) - Y(DK0 + 0.1));
    }
    if (coach) { // 짐칸 문 (바퀴 사이)
      const b0 = fo + r + 0.35, b1 = L / 2 - zR - r - 0.35, n = 3, bw = (b1 - b0) / n;
      g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 3;
      for (let i = 0; i < n; i++) {
        const [rx, ry, rw, rh] = rect(b0 + i * bw + 0.04, b0 + (i + 1) * bw - 0.04, 0.4, wBot - 0.3);
        roundRect(g, rx, ry, rw, rh, 8); g.stroke();
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(rx + rw / 2 - 18, ry + rh - 16, 36, 5);
      }
    }
    if (!isRight && !trailer) { g.fillStyle = '#111417'; g.fillRect(...rect(crF, 1.62, wBot - 0.32, wTop)); cut(g, ...rect(crF + 0.02, 1.56, wBot - 0.3, wTop - 0.04), 8, 'rgba(10,16,20,0.55)'); }
    if (isRight) {
      const dTop = dd ? DK0 : wTop + 0.02;
      cut(g, ...rect(d0, d0 + doorW, skirt - 0.05, dTop), 4, null);
      if (mdC !== null) { const dm = L / 2 - mdC; cut(g, ...rect(dm - doorW / 2, dm + doorW / 2, skirt - 0.05, dTop), 4, null); }
    }
    g.fillStyle = liv.text; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${Math.round(0.18 * pxm)}px "Noto Sans KR", sans-serif`;
    if (coach) g.fillText(liv.id === 'sky' ? '공항 리무진  AIRPORT LIMOUSINE' : '시외 우등  PREMIUM EXPRESS', X(L * 0.5), Y(wBot - 0.16));
    else if (!country) g.fillText(opts.company || '광주 시내버스', X(L * 0.42), Y(0.8));
    g.font = `700 ${Math.round(0.13 * pxm)}px "Noto Sans KR", sans-serif`;
    if (spec.h2) g.fillText('수소전기버스  HYDROGEN', X(L * 0.42), Y(0.64));
    else if (spec.ev) g.fillText('친환경 전기버스  ELECTRIC', X(L * 0.42), Y(0.64));
    else if (spec.cng) g.fillText('CNG 천연가스버스', X(L * 0.42), Y(0.64));
    if (low) { g.fillStyle = '#1a6fd1'; g.font = `800 ${Math.round(0.15 * pxm)}px sans-serif`; g.fillText('♿ 저상버스', X(L * 0.42), Y(0.95)); }
    // 📢 버스 광고 랩핑 (관리자 모드 '광고 랩핑' 투자를 하면 버스 옆에 광고가 붙어요)
    if (globalThis.__RK_ADS && !country && !coach && !lod) {
      const AD = BUS_ADS[(adSeed = (adSeed + 1) % BUS_ADS.length)];
      const a0 = isRight ? d0 + doorW + 0.25 : L * 0.5, a1 = isRight ? (mdC !== null ? L / 2 - mdC - doorW / 2 - 0.25 : L * 0.55) : L * 0.86;
      if (a1 - a0 > 1.4) {
        const [rx, ry, rw, rh] = rect(a0, a1, 0.42, wBot - 0.14);
        const gr = g.createLinearGradient(rx, 0, rx + rw, 0); gr.addColorStop(0, AD[1]); gr.addColorStop(1, AD[2]);
        g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `900 ${Math.round(Math.min(rh * 0.42, rw / (AD[0].length * 0.75)))}px "Noto Sans KR", sans-serif`; g.fillText(AD[0], rx + rw / 2, ry + rh * 0.42);
        g.font = `700 ${Math.round(rh * 0.2)}px "Noto Sans KR", sans-serif`; g.fillText(AD[3], rx + rw / 2, ry + rh * 0.78);
      }
    }
    for (const za of trailer ? [zR] : [zF, zR]) {
      const dx = X(L / 2 - za);
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(dx, Y(r), (r + 0.1) * pxm, 0, Math.PI * 2); g.fill(); g.restore();
      g.strokeStyle = '#0d0e10'; g.lineWidth = 7; g.beginPath(); g.arc(dx, Y(r), (r + 0.13) * pxm, Math.PI, 0); g.stroke();
    }
  });
  for (const isRight of [false, true]) {
    const m = new THREE.MeshStandardMaterial({ map: sideTex(isRight), transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.28, metalness: 0.2, envMap: ENV.map, envMapIntensity: 0.8 });
    const p = new THREE.Mesh(GEO.plane, m);
    p.scale.set(sideL, topY - skirt, 1);
    p.rotation.y = isRight ? -Math.PI / 2 : Math.PI / 2;
    p.position.set(isRight ? -W / 2 : W / 2, (topY + skirt) / 2, sideZ);
    p.castShadow = true;
    body.add(p);
  }
  // 🪟 밖에서 본 옆 유리: 실제 버스처럼 짙고 하늘이 비치게 (전에는 속이 훤히 비쳐 뼈대만 있는 차 같았어요). 바깥 면만 그려서 안에서 내다볼 때는 그대로 맑아요
  if (!dd) {
    const gm = lod ? MAT.glass : MAT.glassOut;
    const gOut = (isRight, da, db, y0, y1) => { if (db - da < 0.3 || y1 - y0 < 0.2) return; const p = new THREE.Mesh(GEO.plane, gm); p.scale.set(db - da, y1 - y0, 1); p.rotation.y = isRight ? -Math.PI / 2 : Math.PI / 2; p.position.set((isRight ? -1 : 1) * (W / 2 + 0.008), (y0 + y1) / 2, L / 2 - (da + db) / 2); p.renderOrder = 2; body.add(p); };
    const end = L - crR - 0.3, mdTo = mdC !== null ? L / 2 - mdC + doorW / 2 + 0.08 : 99, mdFrom = mdC !== null ? L / 2 - mdC - doorW / 2 - 0.08 : 99, y1 = wTop - 0.04, up = low && mdC !== null ? 0.22 : 0;
    let rzL = 99; if (up) for (let d = 1.6; d < end; d += 1.42) if (d + 0.71 > mdTo - 0.08) { rzL = d; break; } // 왼쪽: 뒤쪽 높은 창이 시작하는 자리
    gOut(false, crF + 0.05, Math.min(rzL, end), wBot, y1); if (rzL < end) gOut(false, rzL, end, wBot + up, y1);
    if (!trailer) gOut(false, crF + 0.05, 1.56, wBot - 0.3, wBot); // 운전석 옆 창 아래쪽
    if (mdC !== null) { gOut(true, d0 + doorW + 0.12, mdFrom, wBot, y1); gOut(true, mdTo, end, wBot + up, y1); } else gOut(true, d0 + doorW + 0.12, end, wBot, y1);
  }

  const hlY = country ? 1.05 : spec.style === 'hb' ? 0.86 : 0.84; // 헤드램프 높이 (앞판 그림과 등화가 같이 씀)
  // ---- 앞면 (볼록한 통유리 + 둥근 모서리) ----
  const front = busEnd(W, H, skirt, topY, crF, country ? 0.18 : 0.12, country ? 0.3 : 0.16, wsBot, (g, cw, ch, k) => {
    const { X, S, Y } = k;
    g.fillStyle = liv.mid; g.fillRect(0, 0, cw, ch);
    g.fillStyle = spec.style === 'km' ? '#15171a' : liv.top; g.fillRect(0, 0, cw, Y(H - 0.6));
    const gx0 = S(k.tot * 0.03), gx1 = S(k.tot * 0.97);
    if (spec.style === 'nd') { g.fillStyle = '#111316'; roundRect(g, 0, Y(H - 0.55), cw, Y(0.7) - Y(H - 0.55), 24); g.fill(); }
    g.fillStyle = '#111417'; roundRect(g, gx0 - 6, Y(H - 0.6) - 4, gx1 - gx0 + 12, Y(wsBot - 0.04) - Y(H - 0.6) + 8, 26); g.fill();
    cut(g, gx0, Y(H - 0.6), gx1 - gx0, Y(wsBot) - Y(H - 0.6), country ? 40 : 26, 'rgba(10,17,23,0.74)'); // 밖에서 본 앞유리: 짙게 (운전석 시점에서는 이 판을 숨겨요)
    { const y0 = Y(H - 0.6), hh = Y(wsBot) - y0, gr = g.createLinearGradient(0, y0, 0, y0 + hh * 0.6); gr.addColorStop(0, 'rgba(170,205,235,0.20)'); gr.addColorStop(1, 'rgba(170,205,235,0)'); g.save(); roundRect(g, gx0, y0, gx1 - gx0, hh, country ? 40 : 26); g.clip(); g.fillStyle = gr; g.fillRect(gx0, y0, gx1 - gx0, hh * 0.6); g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(gx0 + (gx1 - gx0) * 0.58, y0); g.lineTo(gx0 + (gx1 - gx0) * 0.72, y0); g.lineTo(gx0 + (gx1 - gx0) * 0.5, y0 + hh); g.lineTo(gx0 + (gx1 - gx0) * 0.36, y0 + hh); g.closePath(); g.fill(); g.restore(); } // 하늘이 비친 빛
    if (spec.style === 'km') { g.fillStyle = '#15171a'; g.fillRect(cw / 2 - 4, Y(H - 0.6), 8, Y(wsBot) - Y(H - 0.6)); }
    if (dd) { g.fillStyle = liv.top; g.fillRect(0, Y(DK1), cw, Y(DK0) - Y(DK1)); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, Y(DK0 + 0.04), cw, 3); }
    g.fillStyle = '#121416'; g.fillRect(S(k.tot * 0.1), Y(wsBot), S(k.tot * 0.8), Y(wsBot - 0.16) - Y(wsBot));
    g.fillStyle = '#cfd5da'; roundRect(g, cw / 2 - 0.35 * 128, Y(wsBot - 0.06), 0.7 * 128, 0.04 * 128, 3); g.fill();
    g.fillStyle = '#15171a';
    if (spec.style === 'km' || spec.style === 'nd') for (const side of [-1, 1]) {
      const xa = side < 0 ? S(0) : S(k.tot), xb = X(side * (W / 2 - 0.62));
      g.beginPath(); g.moveTo(xa, Y(0.98)); g.quadraticCurveTo((xa + xb) / 2, Y(1.02), xb, Y(0.9)); g.lineTo(xb, Y(0.72)); g.quadraticCurveTo((xa + xb) / 2, Y(0.66), xa, Y(0.7)); g.closePath(); g.fill();
    }
    if (spec.style === 'hb' || coach) { // 앞유리 아래: 차체색 판 + 노선색 V자 장식
      g.fillStyle = liv.top;
      g.beginPath(); g.moveTo(0, Y(wsBot - 0.2)); g.quadraticCurveTo(cw / 2, Y(wsBot - 0.42), cw, Y(wsBot - 0.2)); g.lineTo(cw, Y(wsBot - 0.27)); g.quadraticCurveTo(cw / 2, Y(wsBot - 0.5), 0, Y(wsBot - 0.27)); g.closePath(); g.fill();
    }
    g.fillStyle = liv.low; g.fillRect(0, Y(0.5), cw, ch);
    // 색 띠: 앞판 아래를 가로지르는 곡선 (노선 색)
    g.fillStyle = liv.top;
    g.beginPath(); g.moveTo(0, Y(0.62)); g.quadraticCurveTo(cw / 2, Y(0.5), cw, Y(0.62)); g.lineTo(cw, Y(0.48)); g.quadraticCurveTo(cw / 2, Y(0.38), 0, Y(0.48)); g.closePath(); g.fill();
    const city = spec.style === 'hb' && !country; // 요즘 시내버스 앞모습 (보내 주신 사진 기준 · 상표는 빼고)
    if (city) {
      const m = 128;
      for (const side of [-1, 1]) { // 헤드램프: 바깥 모서리로 치켜 올라간 맑은 렌즈 + 바깥쪽 주황 깜빡이
        const xo = X(side * (W / 2 - 0.1)), xi = X(side * (W / 2 - 0.86)), y = Y(hlY);
        const shape = () => { g.beginPath(); g.moveTo(xo, y - 0.27 * m); g.quadraticCurveTo(xo + (xi - xo) * 0.2, y - 0.17 * m, xi, y - 0.1 * m); g.quadraticCurveTo(xi - (xo - xi) * 0.04, y + 0.03 * m, xi + (xo - xi) * 0.1, y + 0.13 * m); g.lineTo(xo, y + 0.17 * m); g.closePath(); };
        const gr = g.createLinearGradient(xi, y - 0.3 * m, xo, y + 0.15 * m); gr.addColorStop(0, '#eef3f7'); gr.addColorStop(0.5, '#c9d3db'); gr.addColorStop(1, '#f6f9fb');
        g.fillStyle = gr; shape(); g.fill(); g.strokeStyle = '#3a4047'; g.lineWidth = 3; g.stroke();
        g.save(); shape(); g.clip(); g.fillStyle = '#f08a1c'; g.fillRect(Math.min(xo, xo - side * 0.1 * m), y - 0.3 * m, 0.1 * m, 0.5 * m); g.fillStyle = 'rgba(40,48,56,.5)'; g.fillRect(Math.min(xi, xo), y + 0.11 * m, Math.abs(xo - xi), 0.07 * m); g.restore();
      }
      // 가운데 은색 날개 장식 (글자 · 상표 없음)
      { const w = 0.62 * m, y = Y(hlY + 0.03), gr = g.createLinearGradient(0, y - 12, 0, y + 12); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(0.5, '#c2c9cf'); gr.addColorStop(1, '#e6eaed');
        g.fillStyle = gr; g.beginPath(); g.moveTo(cw / 2 - w, y - 7); g.quadraticCurveTo(cw / 2, y - 16, cw / 2 + w, y - 7); g.quadraticCurveTo(cw / 2 + w + 10, y + 2, cw / 2 + w - 6, y + 9); g.quadraticCurveTo(cw / 2, y + 16, cw / 2 - w + 6, y + 9); g.quadraticCurveTo(cw / 2 - w - 10, y + 2, cw / 2 - w, y - 7); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(60,68,76,.55)'; g.lineWidth = 2; g.stroke(); g.fillStyle = 'rgba(40,46,52,.55)'; roundRect(g, cw / 2 - w * 0.55, y - 2, w * 1.1, 4, 2); g.fill(); }
      if (low) for (let q = 0; q < 3; q++) { const cx = X(-(0.34 + q * 0.15)), cy = Y(wsBot - 0.25); g.fillStyle = '#2a8fd6'; g.beginPath(); g.arc(cx, cy, 0.055 * m, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy - 3, 0.02 * m, 0, Math.PI * 2); g.fill(); g.fillRect(cx - 2.5, cy, 5, 0.035 * m); } // 저상 · 교통약자 표시 (동그라미 그림)
    } else {
    // 헤드램프 자리 (어두운 둥근 틀)
    for (const side of [-1, 1]) {
      const cx = X(side * (W / 2 - 0.55)), w = 0.78 * 128, h = 0.3 * 128, y = Y(hlY + 0.17);
      g.fillStyle = '#0c0e10'; roundRect(g, cx - w / 2, y, w, h, 14); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.stroke();
    }
    // 그릴 (가운데 가로 슬롯)
    const gw = 0.95 * 128, gy = Y(hlY + 0.12);
    g.fillStyle = '#16191c'; roundRect(g, cw / 2 - gw / 2, gy, gw, 0.24 * 128, 10); g.fill();
    g.fillStyle = '#2c3136'; for (let i = 0; i < 4; i++) g.fillRect(cw / 2 - gw / 2 + 10, gy + 6 + i * 7, gw - 20, 3);
    g.fillStyle = '#d9dee3'; roundRect(g, cw / 2 - 0.2 * 128, Y(hlY) - 4, 0.4 * 128, 8, 4); g.fill(); // 무늬 · 글자 없는 은색 띠 (상표 같은 것은 안 그려요)
    }
    // 범퍼 아래 검은 립 + 견인 고리 덮개
    g.fillStyle = '#1a1c1f'; roundRect(g, cw / 2 - 0.55 * 128, Y(0.3), 1.1 * 128, 0.08 * 128, 6); g.fill();
    if (country) { g.fillStyle = '#1b1d20'; roundRect(g, cw / 2 - 0.55 * 128, Y(1.0), 1.1 * 128, 0.3 * 128, 10); g.fill(); }
  });
  const fMat = new THREE.MeshStandardMaterial({ map: front.tex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.22, metalness: 0.2, envMap: ENV.map });
  front.geo.translate(0, 0, L / 2 - crF); front.top.translate(0, 0, L / 2 - crF);
  const fm = new THREE.Mesh(front.geo, fMat); fm.castShadow = true; if (!trailer) body.add(fm);
  obj.frontMesh = fm; // 운전석 시점에서는 숨김 (짙은 앞유리 때문에 앞이 안 보이던 문제)
  // 안쪽에서 보이는 앞유리 틀 (A필러 · 위 가로대) — 밖에서는 앞판에 가려 안 보임
  if (!trailer) for (const sx of [1, -1]) M.add(GEO.box, MAT.black, mx(sx * (W / 2 - 0.035), (wsBot + H - 0.6) / 2, L / 2 - crF - 0.04, 0, 0, 0, 0.05, H - 0.6 - wsBot, 0.06));
  if (!trailer) M.add(GEO.box, MAT.black, mx(0, H - 0.5, L / 2 - crF - 0.04, 0, 0, 0, W - 0.1, 0.22, 0.08));
  const frontZ = (x, y) => L / 2 - crF + front.surf(x, y);

  // ---- 뒷면 ----
  const rear = busEnd(W, H, skirt, topY, crR, 0.03, 0, wsBot, (g, cw, ch, k) => {
    const { S, Y } = k;
    const wy1 = low || country ? H - 0.95 : H - 1.35;
    if (liv.gj) { // 광주 시내버스 뒷모습: 위는 흰색 + 큰 노선 번호 전광판, 아래는 노선색
      g.fillStyle = '#f3f3ef'; g.fillRect(0, 0, cw, ch);
      g.fillStyle = liv.rear || liv.main; g.fillRect(0, Y(wBot - 0.05), cw, ch);
      g.fillStyle = '#121518'; roundRect(g, S(k.tot * 0.1), Y(H - 0.4), S(k.tot * 0.8), Y(wy1 - 0.1) - Y(H - 0.4), 14); g.fill();
      g.fillStyle = '#b9bec4'; roundRect(g, S(k.tot * 0.3), Y(wBot + 0.1), S(k.tot * 0.4), 0.07 * 128, 4); g.fill(); // 은색 가로 장식
    } else {
    g.fillStyle = liv.mid; g.fillRect(0, 0, cw, ch);
    g.fillStyle = liv.top; g.fillRect(0, 0, cw, Y(H - 0.5));
    g.fillStyle = liv.low; g.fillRect(0, Y(wBot - 0.05), cw, ch);
    g.fillStyle = '#111417'; roundRect(g, S(k.tot * 0.14), Y(H - 0.48), S(k.tot * 0.72), Y(wy1 - 0.03) - Y(H - 0.48), 10); g.fill();
    cut(g, S(k.tot * 0.15), Y(H - 0.5), S(k.tot * 0.7), Y(wy1) - Y(H - 0.5), 10);
    }
    g.fillStyle = '#2a2d31';
    const ey0 = Y(low ? 1.55 : 1.35), ey1 = Y(0.72);
    roundRect(g, S(k.tot * 0.2), ey0, S(k.tot * 0.6), ey1 - ey0, 10); g.fill();
    g.strokeStyle = '#454a50'; g.lineWidth = 3;
    for (let y = ey0 + 8; y < ey1 - 4; y += 10) { g.beginPath(); g.moveTo(S(k.tot * 0.22), y); g.lineTo(S(k.tot * 0.78), y); g.stroke(); }
  });
  const rMat = new THREE.MeshStandardMaterial({ map: rear.tex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.25, metalness: 0.2, envMap: ENV.map });
  rear.geo.translate(0, 0, L / 2 - crR); rear.geo.rotateY(Math.PI);
  rear.top.translate(0, 0, L / 2 - crR); rear.top.rotateY(Math.PI);
  const rm = new THREE.Mesh(rear.geo, rMat); rm.castShadow = true; body.add(rm);

  // ---- 지붕 (둥근 단면) + 배터리/CNG 덮개 ----
  const roofMat = paintMat(liv.gj ? '#f3f3ef' : liv.top);
  const rs = new THREE.Shape();
  const capR = H - topY;
  rs.moveTo(-W / 2, topY - 0.01); rs.lineTo(W / 2, topY - 0.01);
  for (let k = 1; k <= 8; k++) { const ph = (k / 8) * Math.PI / 2; rs.lineTo(W / 2 - capR * (1 - Math.cos(ph)), topY + capR * Math.sin(ph)); }
  for (let k = 0; k <= 8; k++) { const ph = Math.PI / 2 - (k / 8) * Math.PI / 2; rs.lineTo(-(W / 2 - capR * (1 - Math.cos(ph))), topY + capR * Math.sin(ph)); }
  rs.closePath();
  const rg = new THREE.ExtrudeGeometry(rs, { depth: sideL, bevelEnabled: false });
  rg.translate(0, 0, -sideL / 2 + sideZ);
  M.add(rg, roofMat); rg.dispose();
  M.add(front.top, roofMat); M.add(rear.top, roofMat);
  const fairing = (z0, z1, h, mat) => {
    const s = new THREE.Shape();
    s.moveTo(z0, H - 0.02); s.lineTo(z0, H + h - 0.25); s.quadraticCurveTo(z0, H + h, z0 + 0.3, H + h); s.lineTo(z1 - 1.4, H + h); s.quadraticCurveTo(z1 - 0.9, H - 0.02, z1, H - 0.02); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: W - 0.5, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0, -(W - 0.5) / 2); g.rotateY(-Math.PI / 2);
    M.add(g, mat); g.dispose();
  };
  const gjRoof = liv.gj && !spec.ev && !spec.h2 && !coach && !country && !dd && !trailer;
  if (gjRoof) { // 광주 CNG 저상버스: 앞머리 위 네모난 가스통 덮개(노선색) + 그 뒤 낮고 긴 흰 에어컨
    const roofBox = (w, h, len, zc, mat, rr) => {
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - rr); s.quadraticCurveTo(w / 2, h, w / 2 - rr, h); s.lineTo(-w / 2 + rr, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - rr); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 });
      g.translate(0, H - 0.04, zc - len / 2); M.add(g, mat); g.dispose();
    };
    const podL = Math.min(3.6, L * 0.3), acL = Math.min(4.2, L * 0.34), pz = L / 2 - crF - 0.15 - podL / 2, az = pz - podL / 2 - 0.25 - acL / 2;
    roofBox(W - 0.32, 0.5, podL, pz, paintMat(liv.main), 0.18);
    roofBox(W - 0.62, 0.3, acL, az, paintMat('#e9ebeb'), 0.1);
    for (const sx of [1, -1]) M.add(GEO.box, MAT.black, mx(sx * ((W - 0.62) / 2 + 0.051), H + 0.12, az, 0, 0, 0, 0.012, 0.09, acL * 0.7)); // 에어컨 옆 통풍구
  } else if (spec.ev) fairing(-L / 2 + 0.5, L / 2 - 2.8, 0.42, roofMat);
  else if (spec.cng) fairing(-1.5, L / 2 - 2.0, 0.4, roofMat);
  else { const ac = new THREE.Shape(); const aw = 0.8, al = 0.8, ar = 0.3; ac.moveTo(-aw + ar, -al); ac.lineTo(aw - ar, -al); ac.quadraticCurveTo(aw, -al, aw, -al + ar); ac.lineTo(aw, al - ar); ac.quadraticCurveTo(aw, al, aw - ar, al); ac.lineTo(-aw + ar, al); ac.quadraticCurveTo(-aw, al, -aw, al - ar); ac.lineTo(-aw, -al + ar); ac.quadraticCurveTo(-aw, -al, -aw + ar, -al);
    const acg = new THREE.ExtrudeGeometry(ac, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3, curveSegments: 5 }); acg.rotateX(-Math.PI / 2); acg.translate(0, H - 0.02, country ? -0.5 : -1.0); M.add(acg, roofMat); acg.dispose(); } // 둥근 에어컨 덮개

  // ---- 바닥/하부/휠하우스 ----
  // 바퀴 자리를 피해서 바닥판을 까는 함수
  const wz = r + 0.18;
  const slab = (y0, y1, z0, z1, mat) => {
    if (z1 - z0 < 0.02) return;
    M.add(GEO.box, mat, mx(0, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, W - 1.4, y1 - y0, z1 - z0));
    const cuts = [[zR - wz, zR + wz], [zF - wz, zF + wz]];
    let a = z0;
    const segs = [];
    for (const [c0, c1] of cuts) { if (c1 <= a || c0 >= z1) continue; if (c0 > a) segs.push([a, c0]); a = Math.max(a, c1); }
    if (a < z1) segs.push([a, z1]);
    for (const [s0, s1] of segs) for (const s of [1, -1]) M.add(GEO.box, mat, mx(s * (W / 2 - 0.37), (y0 + y1) / 2, (s0 + s1) / 2, 0, 0, 0, 0.66, y1 - y0, s1 - s0));
  };
  slab(floorY - 0.08, floorY, -L / 2 + 0.05, L / 2 - 0.05, MAT.busFloor);
  M.add(GEO.box, MAT.under, mx(0, (floorY - 0.08 + 0.3) / 2, 0, 0, 0, 0, W - 1.42, Math.max(0.05, floorY - 0.38), L - 0.4));
  for (const za of [zF, zR]) {
    for (const s of [1, -1]) {
      M.add(GEO.box, MAT.busFloor, mx(s * (W / 2 - 0.37), 2 * r + 0.12, za, 0, 0, 0, 0.66, 0.06, 2 * wz));
      M.add(GEO.box, MAT.under, mx(s * (W / 2 - 0.71), (2 * r + 0.15) / 2, za, 0, 0, 0, 0.04, 2 * r + 0.15, 2 * wz));
    }
  }
  // 저상버스 뒤쪽 단차 / 고상버스 계단
  let platZ = -99;
  if (low && mdC !== null) {
    platZ = mdC - doorW / 2 - 0.35;
    slab(floorY, floorY + 0.36, -L / 2 + 0.05, platZ, MAT.busFloor);
  }
  if (!low) {
    const doors = [fdC]; if (mdC !== null) doors.push(mdC);
    for (const dz of doors) {
      const st = (floorY - 0.32) / 3;
      for (let k = 1; k <= 2; k++) M.add(GEO.box, MAT.busFloor, mx(-W / 2 + 0.5 - (k - 1) * 0.0, 0.32 + st * k - st / 2, dz, 0, 0, 0, 0.9 - (k - 1) * 0.3, st * k, doorW - 0.05));
    }
  }

  // ---- 실내 ----
  const ceilY = dd ? DK0 : roofY;
  obj.seatSpots = [];
  const seat = (x, z, base, mat, rot = 0) => {
    if (!lod && Math.abs(rot) < 0.01 && base < floorY + 0.5) obj.seatSpots.push({ x, y: base + 0.49, z: z + 0.02, used: false });
    M.add(GEO.box, mat, mx(x, base + 0.44, z, 0, rot, 0, 0.42, 0.1, 0.42));
    const bx = x - Math.sin(rot) * 0.2, bz = z - Math.cos(rot) * 0.2;
    M.add(GEO.box, mat, mx(bx, base + 0.76, bz, -0.12, rot, 0, 0.42, 0.56, 0.08));
    if (coach) M.add(GEO.box, mat, mx(bx - Math.sin(rot) * 0.03, base + 1.14, bz - Math.cos(rot) * 0.03, -0.12, rot, 0, 0.36, 0.24, 0.1)); // 우등 머리받침
    M.add(GEO.box, MAT.trim, mx(x, base + 0.2, z, 0, rot, 0, 0.08, 0.4, 0.08));
  };
  obj.floorAt = (z) => (low && z < platZ ? floorY + 0.36 : floorY);
  if (!lod) {
    const baseAt = (z) => (z < platZ ? floorY + 0.36 : floorY);
    const onHump = (z) => low && (Math.abs(z - zF) < r + 0.3 || Math.abs(z - zR) < r + 0.3);
    let count = 0;
    const LY = BC && BC.layout, pitch = LY === 'more' ? 0.74 : 0.8; // 좌석 배치: 기본 · 좌석 많이 · 서서 가는 공간 넓게
    for (let z = L / 2 - 2.35; z > -L / 2 + 1.1; z -= pitch) {
      if (country && z > L / 2 - 2.0) continue;
      const hump = onHump(z);
      const b = hump ? 2 * r + 0.12 - 0.3 : baseAt(z);
      seat(W / 2 - 0.32, z, b, MAT.seatBlue); if (LY !== 'less') seat(W / 2 - 0.76, z, b, MAT.seatBlue);
    }
    for (let z = fdC - doorW / 2 - 0.6; z > -L / 2 + 1.1; z -= pitch) {
      if (mdC !== null && z < mdC + doorW / 2 + 0.45 && z > mdC - doorW / 2 - 0.45) continue;
      const hump = onHump(z);
      const b = hump ? 2 * r + 0.12 - 0.3 : baseAt(z);
      const mat = count < 2 ? MAT.seatOrange : count === 2 ? MAT.seatPink : MAT.seatBlue; // 교통약자석 / 임산부 배려석
      seat(-W / 2 + 0.32, z, b, mat);
      if ((LY === 'more' || !(low && z > (mdC ?? -99))) && LY !== 'less') seat(-W / 2 + 0.76, z, b, mat);
      count++;
    }
    for (let i = 0; i < 5; i++) seat(-W / 2 + 0.35 + i * ((W - 0.7) / 4), -L / 2 + 0.5, baseAt(-L / 2 + 0.5), MAT.seatBlue);
    if (!coach) {
    // 기둥/손잡이
    const pole = (x, z, y0) => M.add(GEO.cyl8, MAT.pole, mx(x, (y0 + ceilY) / 2, z, 0, 0, 0, 0.022, ceilY - y0, 0.022));
    pole(-W / 2 + 1.0, fdC - doorW / 2 - 0.1, floorY); pole(-0.25, fdC - 0.2, floorY);
    if (mdC !== null) { pole(-W / 2 + 0.95, mdC + doorW / 2 + 0.05, floorY); pole(-W / 2 + 0.95, mdC - doorW / 2 - 0.05, floorY); }
    for (let z = L / 2 - 3; z > -L / 2 + 1.5; z -= 2.4) { pole(0.45, z, baseAt(z)); }
    for (const x of [0.5, -0.5]) M.add(GEO.cyl8, MAT.pole, mx(x, ceilY - 0.28, -0.3, Math.PI / 2, 0, 0, 0.02, L - 3.4, 0.02));
    // 손잡이 끈 (천장 봉에 매달린 삼각 손잡이)
    for (const x of [0.5, -0.5]) for (let z = L / 2 - 2.2; z > -L / 2 + 1.6; z -= 0.42) {
      M.add(GEO.box, MAT.strap, mx(x, ceilY - 0.4, z, 0, 0, 0, 0.035, 0.22, 0.012));
      M.add(GEO.box, MAT.handle, mx(x, ceilY - 0.53, z, 0, 0, 0, 0.1, 0.02, 0.025));
      M.add(GEO.box, MAT.handle, mx(x - 0.032, ceilY - 0.49, z, 0, 0, -0.55, 0.018, 0.085, 0.025));
      M.add(GEO.box, MAT.handle, mx(x + 0.032, ceilY - 0.49, z, 0, 0, 0.55, 0.018, 0.085, 0.025));
    }
    // 하차벨 (STOP): 세로 봉마다 + 창가 벽마다
    const bell = (x, y, z, ry) => { M.add(GEO.cyl8, MAT.bell, mx(x, y, z, Math.PI / 2, ry, 0, 0.07, 0.04, 0.07)); M.add(GEO.box, MAT.handle, mx(x, y, z, 0, ry, 0, 0.05, 0.05, 0.05)); };
    for (let z = L / 2 - 3; z > -L / 2 + 1.5; z -= 2.4) bell(0.45, baseAt(z) + 1.35, z + 0.03, 0);
    for (let z = L / 2 - 2.6; z > -L / 2 + 1.5; z -= 1.6) bell(-W / 2 + 0.07, baseAt(z) + 1.15, z, Math.PI / 2);
    if (mdC !== null) bell(-W / 2 + 0.95, floorY + 1.35, mdC + doorW / 2 + 0.08, 0);
    }
    // 천장 + 조명
    if (!dd) {
    M.add(GEO.box, MAT.busCeil, mx(0, ceilY - 0.02, 0, 0, 0, 0, W - 0.1, 0.03, L - 0.12));
    for (const x of [0.75, -0.75]) M.add(GEO.box, MAT.cabinLight, mx(x, ceilY - 0.05, -0.2, 0, 0, 0, 0.12, 0.03, L - 3));
    }
    // 2층 버스: 2층 바닥 · 좌석 · 천장 (앞쪽 계단 구멍은 비워 둠)
    if (dd) {
      const uz0 = -L / 2 + 0.1, uz1 = L / 2 - 1.9, hole = [fdC - doorW / 2 - 1.3, fdC - doorW / 2 - 0.1];
      M.add(GEO.box, MAT.busFloor, mx(0, DK0 + 0.04, (uz0 + hole[0]) / 2, 0, 0, 0, W - 0.08, 0.1, hole[0] - uz0));
      M.add(GEO.box, MAT.busFloor, mx(0, DK0 + 0.04, (hole[1] + uz1) / 2, 0, 0, 0, W - 0.08, 0.1, uz1 - hole[1]));
      M.add(GEO.box, MAT.busFloor, mx(W / 2 - 0.5, DK0 + 0.04, (hole[0] + hole[1]) / 2, 0, 0, 0, 0.9, 0.1, hole[1] - hole[0]));
      for (let k = 0; k < 6; k++) M.add(GEO.box, MAT.busFloor, mx(-W / 2 + 0.55, floorY + (k + 0.5) * (DK0 - floorY) / 6, hole[1] - (k + 0.5) * ((hole[1] - hole[0]) / 6), 0, 0, 0, 0.8, 0.06, 0.24));
      for (let z = L / 2 - 2.3; z > -L / 2 + 0.8; z -= 0.82) {
        if (z < hole[1] + 0.3 && z > hole[0] - 0.3) continue;
        for (const x of [W / 2 - 0.32, W / 2 - 0.76, -W / 2 + 0.32, -W / 2 + 0.76]) seat(x, z, DK0 + 0.09, MAT.seatBlue);
      }
      M.add(GEO.box, MAT.busCeil, mx(0, roofY - 0.02, 0, 0, 0, 0, W - 0.1, 0.03, L - 0.12));
      for (const x of [0.75, -0.75]) M.add(GEO.box, MAT.cabinLight, mx(x, roofY - 0.05, -0.2, 0, 0, 0, 0.12, 0.03, L - 3));
      M.add(GEO.box, MAT.busFloor, mx(0, DK0 + 0.2, L / 2 - 1.88, 0, 0, 0, W - 0.1, 0.4, 0.06)); // 2층 앞 칸막이
    }
    if (!trailer) {
    // 운전석
    const dX = W / 2 - 0.62, dZ = L / 2 - 1.25;
    seat(dX, dZ, dFloor + 0.12, MAT.seat);
    M.add(GEO.box, MAT.interior, mx(W / 2 - 0.75, dFloor + 0.75, L / 2 - 0.45, 0, 0, 0, 1.25, 0.32, 0.6));
    M.add(GEO.box, MAT.interior, mx(-0.1, Math.min(floorY + 0.5, dFloor + 0.7), L / 2 - 0.35, 0, 0, 0, 1.6, 0.25, 0.35));
    // 운전석 보호 칸막이 (버스 만들기에서 끌 수 있어요)
    if (!BC || BC.part !== false) M.add(GEO.box, MAT.glass, mx(W / 2 - 1.08, floorY + 1.0, dZ - 0.23, 0, 0, 0, 0.03, 0.9, 0.64)); // 앞쪽은 태블릿이 보이게 짧게
    }
    // 교통카드 단말기
    M.add(GEO.box, MAT.trim, mx(0.05, floorY + 0.55, L / 2 - 1.55, 0, 0, 0, 0.06, 1.1, 0.06));
    M.add(GEO.box, MAT.trim, mx(0.05, floorY + 1.15, L / 2 - 1.55, 0, 0, 0, 0.18, 0.24, 0.14));
    M.add(GEO.box, MAT.screen, mx(-0.04, floorY + 1.17, L / 2 - 1.55, 0, 0, 0, 0.01, 0.12, 0.1));
    if (mdC !== null) {
      M.add(GEO.box, MAT.trim, mx(-W / 2 + 1.05, floorY + 1.2, mdC + doorW / 2 + 0.06, 0, 0, 0, 0.14, 0.2, 0.06));
      M.add(GEO.box, MAT.screen, mx(-W / 2 + 1.05, floorY + 1.2, mdC + doorW / 2 + 0.02, 0, 0, 0, 0.1, 0.12, 0.01));
    }
    // 하차벨 버튼 (기둥마다 빨간 버튼)
    if (!coach) for (let z = L / 2 - 3; z > -L / 2 + 1.5; z -= 2.4) M.add(GEO.box, MAT.seatPink, mx(0.45, baseAt(z) + 1.25, z - 0.03, 0, 0, 0, 0.06, 0.08, 0.04));
  }

  // ---- 등화 ----
  const lights = lightMats(lod);
  obj.lights = lights;
  const hl = hlY;
  const rearZ = (x, y) => -(L / 2 - crR + rear.surf(x, y));
  for (const s of [1, -1]) {
    // 프로젝터 램프 2개 (둥근 렌즈) + 위쪽 LED 주간등 띠
    for (const xo of [W / 2 - 0.36, W / 2 - 0.62]) {
      const z = frontZ(s * xo, hl) - 0.005;
      M.add(GEO.cyl, MAT.black, mx(s * xo, hl, z - 0.01, Math.PI / 2, 0, 0, 0.1, 0.05, 0.1));
      M.add(GEO.cyl, lights.head, mx(s * xo, hl, z + 0.012, Math.PI / 2, 0, 0, 0.075, 0.03, 0.075));
    }
    if (!(spec.style === 'hb' && !country)) M.add(GEO.box, lights.head, mx(s * (W / 2 - 0.55), hl + 0.11, frontZ(s * (W / 2 - 0.55), hl + 0.11) - 0.002, 0, s * -0.1, 0, 0.66, 0.022, 0.04));
    M.add(GEO.box, lights.head, mx(s * (W / 2 - 0.2), hl - 0.02, frontZ(s * (W / 2 - 0.2), hl) - 0.004, 0, 0, 0, 0.022, 0.2, 0.04));
    M.add(GEO.box, lights.tail, mx(s * (W / 2 - 0.3), 1.0, rearZ(s * (W / 2 - 0.3), 1) - 0.01, 0, 0, 0, 0.2, 0.62, 0.06));
    M.add(GEO.box, lights.tail, mx(s * (W / 2 - 0.5), H - 0.42, rearZ(s * (W / 2 - 0.5), H - 0.42) - 0.01, 0, 0, 0, 0.14, 0.07, 0.05));
    M.add(GEO.box, AMBER, mx(s * (W / 2 - 0.5), H - 0.15, frontZ(s * (W / 2 - 0.5), H - 0.15) - 0.02, 0, 0, 0, 0.1, 0.05, 0.06)); // 지붕 앞 모서리 주황 표시등
  }
  M.add(GEO.box, lights.indL, mx(W / 2 - 0.25, hl - 0.08, frontZ(W / 2 - 0.25, hl) - 0.02, 0, 0, 0, 0.12, 0.08, 0.06));
  M.add(GEO.box, lights.indR, mx(-(W / 2 - 0.25), hl - 0.08, frontZ(W / 2 - 0.25, hl) - 0.02, 0, 0, 0, 0.12, 0.08, 0.06));
  M.add(GEO.box, lights.indL, mx(W / 2 - 0.3, 1.42, rearZ(W / 2 - 0.3, 1.42) - 0.01, 0, 0, 0, 0.2, 0.16, 0.06));
  M.add(GEO.box, lights.indR, mx(-(W / 2 - 0.3), 1.42, rearZ(W / 2 - 0.3, 1.42) - 0.01, 0, 0, 0, 0.2, 0.16, 0.06));
  M.add(GEO.box, lights.indL, mx(W / 2 + 0.005, 0.95, L / 2 - 1.8, 0, 0, 0, 0.02, 0.06, 0.16));
  M.add(GEO.box, lights.indR, mx(-W / 2 - 0.005, 0.95, L / 2 - 1.8, 0, 0, 0, 0.02, 0.06, 0.16));
  M.add(GEO.box, lights.rev, mx(0.5, 0.62, rearZ(0.5, 0.62) - 0.01, 0, 0, 0, 0.14, 0.1, 0.05));
  M.add(GEO.box, MAT.trim, mx(0, skirt + 0.06, frontZ(0, 0.4) - 0.04, 0, 0, 0, W - 0.5, 0.12, 0.1));
  M.add(GEO.box, MAT.trim, mx(0, skirt + 0.06, rearZ(0, 0.4) + 0.04, 0, 0, 0, W - 0.5, 0.12, 0.1));

  // ---- 토끼귀 미러 ---- (모서리가 둥근 네모 거울 + 뒤로 불룩한 까만 틀)
  const mirrorFaces = [];
  if (!trailer) for (const s of [1, -1]) {
    const ax = s * (W / 2 - 0.12), ay = H - 0.3, az = frontZ(s * (W / 2 - 0.12), H - 0.3) - 0.05;
    const bx = s * (W / 2 + 0.22), by = H - 0.2, bz = L / 2 + 0.48;
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
    const arm = new THREE.Mesh(GEO.cyl8, MAT.black);
    arm.scale.set(0.03, len, 0.03);
    arm.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    body.add(arm);
    M.add(GEO.cyl8, MAT.black, mx(bx, by - 0.3, bz, 0, 0, 0, 0.03, 0.6, 0.03));
    const mg = mirGeo(); M.add(mg.box, MAT.black, mx(bx, by - 0.85, bz, 0, s * 0.12, 0, 1, 1, 1));
    M.add(GEO.cyl8, MAT.black, mx(bx, by - 0.52, bz + 0.01, 0, 0, 0, 0.02, 0.1, 0.02));
    const face = new THREE.Mesh(mg.face, MAT.mirror);
    face.scale.set(0.28, 0.6, 1);
    face.position.set(bx - s * 0.0005, by - 0.85, bz - 0.006);
    face.rotation.y = Math.PI + s * 0.12;
    body.add(face);
    mirrorFaces.push(face);
  }
  obj.mirrorFaces = mirrorFaces;
  obj.mirrorPos = [new THREE.Vector3(W / 2 + 0.22, H - 1.05, L / 2 + 0.4), new THREE.Vector3(-W / 2 - 0.22, H - 1.05, L / 2 + 0.4)];

  M.build(body, { cast: true });

  // ---- 문 (앞문/뒷문, 2짝 플러그 도어) ----
  const doorH = wTop + 0.04 - (skirt - 0.02);
  const mkDoor = (zc) => {
    const door = { leaves: [], t: 0, target: 0, zc };
    for (const sgn of [1, -1]) {
      const leaf = new THREE.Group();
      const gl = new THREE.Mesh(GEO.box, MAT.doorGlass); gl.scale.set(0.03, doorH - 0.1, doorW / 2 - 0.06); leaf.add(gl);
      if (!lod) { const go = new THREE.Mesh(GEO.plane, MAT.glassOut); go.scale.set(doorW / 2 - 0.06, doorH - 0.1, 1); go.rotation.y = -Math.PI / 2; go.position.x = -0.02; go.renderOrder = 2; leaf.add(go); } // 밖에서 본 문 유리도 짙게 (닫힌 문이 뻥 뚫린 것처럼 보였어요)
      const fr = new Merger();
      fr.add(GEO.box, MAT.black, mx(0, doorH / 2 - 0.04, 0, 0, 0, 0, 0.05, 0.08, doorW / 2 - 0.02));
      fr.add(GEO.box, MAT.black, mx(0, -doorH / 2 + 0.04, 0, 0, 0, 0, 0.05, 0.08, doorW / 2 - 0.02));
      fr.add(GEO.box, MAT.black, mx(0, 0, sgn * (doorW / 4 - 0.02), 0, 0, 0, 0.05, doorH, 0.05));
      fr.add(GEO.box, MAT.black, mx(0, 0, -sgn * (doorW / 4 - 0.02), 0, 0, 0, 0.05, doorH, 0.03));
      fr.add(GEO.box, MAT.pole, mx(0.04, 0.1, -sgn * (doorW / 4 - 0.1), 0, 0, 0, 0.02, doorH * 0.5, 0.02));
      fr.build(leaf);
      leaf.position.set(-W / 2 - 0.01, skirt - 0.02 + doorH / 2, zc + sgn * doorW / 4);
      leaf.userData = { sgn, z0: zc + sgn * doorW / 4 };
      body.add(leaf);
      door.leaves.push(leaf);
    }
    obj.doors.push(door);
  };
  mkDoor(fdC);
  if (mdC !== null) mkDoor(mdC);
  obj.kneel = 0;
  obj.updateDoors = (dt) => {
    // 저상버스 닐링: 문이 열리면 차체를 문 쪽으로 7cm 낮춰 타기 쉽게
    if (low) {
      const want = !obj.kneelOff && obj.doors.some((d) => d.target > 0) ? 1 : 0;
      obj.kneel += clamp(want - obj.kneel, -dt * 1.6, dt * 1.6);
      body.position.y = -0.07 * obj.kneel;
    }
    for (const d of obj.doors) {
      d.t += clamp(d.target - d.t, -dt * 1.1, dt * 1.1);
      const t = d.t, out = Math.min(1, t * 3) * 0.1, slide = Math.max(0, (t - 0.2) / 0.8);
      for (const lf of d.leaves) {
        lf.position.x = -W / 2 - 0.01 - out;
        lf.position.z = lf.userData.z0 + lf.userData.sgn * (doorW / 2 - 0.08) * (slide * slide * (3 - 2 * slide));
      }
    }
  };

  // ---- 와이퍼 ----
  if (!trailer) for (const px of [-0.95, 0.12]) {
    const pivot = new THREE.Group();
    pivot.position.set(px, wsBot + 0.06, frontZ(px, wsBot + 0.06) + 0.03);
    pivot.rotation.x = -0.12;
    const arm = new THREE.Mesh(GEO.box, MAT.black);
    arm.scale.set(0.025, country ? 0.75 : 0.95, 0.02);
    arm.position.y = country ? 0.375 : 0.475;
    pivot.add(arm);
    pivot.rotation.z = -1.45;
    body.add(pivot);
    obj.wipers.push(pivot);
  }

  // ---- 행선판 LED ----
  const signF = makeLED(512, 64);
  const sf = new THREE.Mesh(GEO.plane, signF.mat);
  sf.scale.set(W - 0.7, 0.34, 1); sf.position.set(0, H - 0.36, frontZ(0, H - 0.36) + 0.012); sf.rotation.x = -0.25; if (!trailer) body.add(sf);
  const signS = makeLED(256, 64);
  const ss = new THREE.Mesh(GEO.plane, signS.mat);
  ss.scale.set(1.1, 0.26, 1); ss.position.set(-W / 2 - 0.012, wTop - 0.25, fdC - doorW / 2 - 0.85); ss.rotation.y = -Math.PI / 2; body.add(ss);
  const gjRear = liv.gj && !country && !coach;
  const signR = gjRear ? makeLED(288, 104) : makeLED(128, 64);
  const sr = new THREE.Mesh(GEO.plane, signR.mat);
  if (gjRear) { const wy1 = low ? H - 0.95 : H - 1.35; sr.scale.set(Math.min(1.5, W * 0.6), Math.min(0.62, (H - 0.45 - wy1) * 0.9), 1); sr.position.set(0, (H - 0.4 + wy1 - 0.1) / 2, -L / 2 - 0.06); } // 광주 버스: 뒤 창 자리 큰 노선 번호판
  else { sr.scale.set(0.7, 0.32, 1); sr.position.set(0, H - 0.3, -L / 2 - 0.012); }
  sr.rotation.y = Math.PI; body.add(sr);
  // 행선판: 앞 = 노선 번호(크게) + 기점 ↔ 종점, 옆 = 번호 + 주요 경유지, 뒤 = 번호
  obj.setSign = (route, dest, color) => {
    const parts = String(dest || '').split(/↔|→|-/).map((t) => t.replace(/\(.*?\)/g, '').trim()).filter(Boolean);
    const ends = parts.length > 1 ? `${parts[0]}↔${parts[parts.length - 1]}` : (parts[0] || '');
    const via = parts.length > 2 ? parts[Math.floor(parts.length / 2)] : ends;
    const num = String(route);
    const lc = BC && BC.led ? BC.led : undefined; // 행선판 글자 색 (주황 · 흰 · 초록 · 하늘)
    signF.set([{ text: num, box: color || '#2a63d4', size: 0.86, gap: 12 }, { text: ends, size: 0.56, max: 512 - 30 - num.length * 40, color: lc }]);
    signS.set([{ text: num, box: color || '#2a63d4', size: 0.78, gap: 10 }, { text: via, size: 0.5, max: 256 - 24 - num.length * 36, color: lc }]);
    if (gjRear) signR.set([{ text: num, size: num.length > 5 ? 0.6 : 0.8, max: 272, color: lc }]); // 광주 버스 뒤 전광판: 큰 노선 번호
    else signR.set([{ text: num, size: num.length > 4 ? 0.62 : 0.86, max: 120, color: lc }]);
  };
  obj.setSign(opts.route || '회송', opts.dest || '차고지', opts.routeColor || '#555');

  // 실내 다음 정류장 안내기 / 계기판
  if (!lod && !trailer) {
    const inner = makeLED(512, 64);
    const im = new THREE.Mesh(GEO.plane, inner.mat);
    im.scale.set(1.3, 0.17, 1); im.position.set(-0.1, roofY - 0.22, L / 2 - 1.7); im.rotation.y = Math.PI; body.add(im);
    obj.setInner = (txt) => inner.set([{ text: txt, size: 0.6, color: '#ff4d3d' }]);
    obj.setInner('안전운행 · 광주 시내버스');
    // ===== 운전석: 넓은 대시보드 · 계기판 후드 · 스위치 판 · 요금 단말기 · 운전대 =====
    const dx = W / 2 - 0.62, fz = L / 2;
    const cockpit = new Merger();
    const dashM = DASH_SILVER; // 사진 속 운전석처럼 은회색 대시보드
    // 앞 유리 아래 대시보드 (차 폭 전체)
    cockpit.add(GEO.box, dashM, mx(0.05, dFloor + 0.98, fz - 0.4, -0.18, 0, 0, W - 0.3, 0.12, 0.42));
    cockpit.add(GEO.box, dashM, mx(0.05, dFloor + 0.6, fz - 0.36, 0, 0, 0, W - 0.3, 0.7, 0.36));
    // 운전석 계기판 후드 (계기판을 감싸는 갓) — 따로 묶어서, 계기판을 작게 화면에 띄울 땐 숨겨 앞을 넓게
    const hoodM = new Merger();
    // 계기판 테두리(검은 판) · 위쪽 갓은 계기판보다 앞(차 앞쪽) · 위로 — 운전석 눈높이에서 바늘이 가리지 않게
    hoodM.add(GEO.box, MAT.black, mx(dx, dFloor + 1.17, fz - 0.47, 0.42, 0, 0, 0.74, 0.31, 0.03));
    // 계기판 집: 대시보드에서 솟은 두툼한 몸통(뒤가 막힘) + 앞으로 나온 챙 — 계기판이 그 안에 쏙 들어가 보이게
    if (!HOOD_MAT) HOOD_MAT = new THREE.MeshStandardMaterial({ color: 0x9da2a8, roughness: 0.7, side: THREE.DoubleSide }); // 계기판 집도 은회색
    const hoodK = BC && BC.hood, pod = podGeo(hoodK === 'box' ? 'box' : 'round'), podMat = BC && BC.dash ? bcol('hood', HOOD_MAT, BC.dash) : HOOD_MAT;
    hoodM.add(pod.body, podMat, mx(dx, dFloor + 1.1618, fz - 0.4817, 0.42, 0, 0, 1, 1, 1)); // 앞면이 계기판 바로 뒤 2cm
    if (hoodK !== 'none') hoodM.add(pod.lip, podMat, mx(dx, dFloor + 1.1924, fz - 0.5502, 0.42, 0, 0, 1, 1, 1)); // 챙: 계기판 앞으로 5.5cm
    const hoodG = new THREE.Group(); hoodM.build(hoodG); body.add(hoodG); obj.dashHood = hoodG;
    // 운전석 오른쪽 스위치 판 (비스듬히)
    cockpit.add(GEO.box, dashM, mx(dx - 0.78, dFloor + 1.0, fz - 0.78, -1.0 + Math.PI / 2, 0.45, 0, 0.5, 0.42, 0.06));
    // 왼쪽 창가 작은 판
    cockpit.add(GEO.box, dashM, mx(dx + 0.62, dFloor + 0.95, fz - 0.9, -0.3, -0.3, 0, 0.22, 0.05, 0.36));
    // 요금 단말기 (기둥 + 화면 상자)
    cockpit.add(GEO.cyl8, MAT.trim, mx(dx - 1.02, dFloor + 0.55, fz - 1.18, 0, 0, 0, 0.035, 1.1, 0.035));
    cockpit.add(GEO.box, MAT.black, mx(dx - 1.02, dFloor + 1.16, fz - 1.18, -0.2, 0.6, 0, 0.2, 0.26, 0.12));
    // 운전대 기둥 · 운전석 의자 등받이
    cockpit.add(GEO.box, MAT.black, mx(dx, dFloor + 0.75, fz - 0.86, -0.55, 0, 0, 0.14, 0.7, 0.14));
    cockpit.add(GEO.box, MAT.seat || MAT.black, mx(dx, dFloor + 0.95, fz - 1.75, 0.08, 0, 0, 0.52, 0.75, 0.1));
    cockpit.build(body);
    // 아날로그 계기판
    const dash = makeBusCluster(!!spec.ev, (BC && BC.cluster) || {});
    const dm = new THREE.Mesh(GEO.plane, dash.mat);
    // 실제 버스처럼: 눈보다 한참 아래, 핸들 너머 (앞 유리 시야를 가리지 않게 작고 낮게)
    dm.scale.set(0.68, 0.266, 1);
    dm.position.set(dx, dFloor + 1.17, fz - 0.5);
    dm.rotation.set(-0.42, Math.PI, 0, 'YXZ');
    body.add(dm);
    obj.dash = dash; obj.dashMesh = dm;
    // 🚌 운전석 오른쪽 태블릿 (운행 단말기 · 옆 카메라)
    { const tab = makeBusTablet(), t = addBusTablet(body, tab, { dx, y: dFloor, z: fz, top: roofY, id: spec.id }); obj.tablet = Object.assign(tab, { mesh: t.mesh, group: t.group, fit: t.fit, setMount: t.set, mapRect: t.map }); }
    // ⚙️ 버튼식 변속기 (사진 속 실제 버스처럼 1 2 3 D N R — 지금 단에 파란 불). 운전대 왼쪽 판에 달려요
    {
      const gt = canvasTex(512, 128, () => {}), gm = new THREE.Mesh(GEO.plane, crispTex(new THREE.MeshBasicMaterial({ map: gt, toneMapped: false, fog: false })));
      const drawPad = (cur) => { const g = gt.image.getContext('2d'), w = 512, h = 128; g.clearRect(0, 0, w, h); g.fillStyle = '#131518'; roundRect(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = '#23262b'; roundRect(g, 8, 8, w - 16, h - 16, 12); g.fill();
        g.fillStyle = '#3a3e45'; roundRect(g, 22, 40, 40, 48, 6); g.fill(); g.strokeStyle = '#8e949b'; g.lineWidth = 3; g.strokeRect(32, 52, 20, 24);
        ['1', '2', '3', 'D', 'N', 'R'].forEach((k, i) => { const x = 74 + i * 71, on = k === cur; g.fillStyle = on ? '#2f6fe0' : '#34383e'; roundRect(g, x, 22, 64, 84, 9); g.fill(); if (on) { g.strokeStyle = '#9cc2ff'; g.lineWidth = 3; g.stroke(); }
          g.fillStyle = on ? '#fff' : '#e6e9ec'; g.font = '800 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, x + 32, 66); });
        gt.needsUpdate = true; };
      let last = null; obj.setGearPad = (k) => { if (k !== last) { last = k; drawPad(k); } }; obj.setGearPad('N');
      gm.scale.set(0.3, 0.075, 1); gm.position.set(dx + 0.53, dFloor + 1.1, fz - 0.6); gm.rotation.set(-0.62, Math.PI + 0.5, 0, 'YXZ'); body.add(gm);
      const back = new THREE.Mesh(GEO.box, DASH_SILVER); back.scale.set(0.36, 0.13, 0.05); back.position.set(dx + 0.545, dFloor + 1.085, fz - 0.57); back.rotation.copy(gm.rotation); body.add(back);
    }
    // 스위치 판 그림 (로커 스위치 · 라벨)
    {
      const st = canvasTex(512, 384, (g, w, h) => {
        g.fillStyle = '#1b1d21'; g.fillRect(0, 0, w, h);
        const names = ['앞문', '뒷문', '비상등', '실내등', '냉방', '난방', '환기', '와이퍼', '안개등', '경음', '무릎', '정차벨'];
        names.forEach((n, i) => { const x = 40 + (i % 4) * 118, y = 40 + Math.floor(i / 4) * 116;
          g.fillStyle = '#2c3036'; g.fillRect(x, y, 86, 56); g.fillStyle = i === 2 ? '#d9261c' : i < 2 ? '#2a7de1' : '#4a5058'; g.fillRect(x + 8, y + 8, 70, 40);
          g.fillStyle = '#dfe4e8'; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.fillText(n, x + 43, y + 82); });
      });
      const sm = new THREE.Mesh(GEO.plane, new THREE.MeshStandardMaterial({ map: st, roughness: 0.6 }));
      sm.scale.set(0.46, 0.36, 1); sm.position.set(dx - 0.78, dFloor + 1.035, fz - 0.78); sm.rotation.set(-1.0, Math.PI + 0.45, 0, 'YXZ');
      body.add(sm);
      // 요금 단말기 화면
      const ft = canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#0e2a1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#5dff9a'; g.font = '800 22px sans-serif'; g.textAlign = 'center'; g.fillText('교통카드', 64, 50); g.font = '700 18px sans-serif'; g.fillText('1,250원', 64, 86); g.fillStyle = '#ffd23a'; g.fillText('환승', 64, 120); });
      const fm = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: ft }));
      fm.scale.set(0.15, 0.19, 1); fm.position.set(dx - 1.02 + Math.sin(0.6 + Math.PI) * 0.065, dFloor + 1.17, fz - 1.18 + Math.cos(0.6 + Math.PI) * 0.065); fm.rotation.set(-0.2, 0.6 + Math.PI, 0, 'YXZ'); body.add(fm);
    }
    // 운전대: 4스포크 + 큰 허브 (버스는 거의 눕혀진 큰 운전대)
    const sw = new THREE.Group();
    const rimM = bcol('wheel', MAT.black, BC && BC.wheelc);
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.03, 12, 40), rimM));
    const hub = new THREE.Mesh(GEO.cyl, MAT.interior); hub.scale.set(0.085, 0.045, 0.085); hub.rotation.x = Math.PI / 2; sw.add(hub); // 가운데 뭉치 (어두운 색 — 밝으면 눈에 거슬려요)
    { const em = new THREE.Mesh(GEO.cyl, MAT.trim); em.scale.set(0.028, 0.05, 0.028); em.rotation.x = Math.PI / 2; sw.add(em); }
    for (const ang of (BC && BC.spokes === 2 ? [Math.PI / 2, -Math.PI / 2] : BC && BC.spokes === 3 ? [Math.PI / 2, -Math.PI / 2, Math.PI] : [Math.PI / 2 + 0.25, -Math.PI / 2 - 0.25, Math.PI + 0.45, Math.PI - 0.45])) { const sp = new THREE.Mesh(GEO.box, MAT.black); sp.scale.set(0.045, 0.2, 0.028); sp.position.set(Math.sin(ang) * 0.13, Math.cos(ang) * 0.13, 0); sp.rotation.z = -ang; sw.add(sp); }
    const swg = new THREE.Group();
    swg.position.set(dx, dFloor + 1.05, fz - 1.0);
    swg.rotation.x = 0.95; // 기둥과 직각 — 앞유리 쪽 테가 높고 운전자 쪽 테가 낮게 (실제 버스 운전대)
    swg.add(sw);
    body.add(swg);
    obj.steeringWheel = sw;
    obj.defaultPitch = -0.27;
  }

  // ---- 겉 부품 (도드라진 범퍼 · 램프 틀 · 고무 몰딩 · 빗물받이 · 옆 표시등 · 뒤 램프 틀 · 배기구) ----
  // 전에는 앞 · 뒤가 그림 한 장 붙인 판이라 밋밋했어요. 실제 버스처럼 튀어나온 부품을 달아 입체로 보이게 해요
  const D = new Merger(); // (몸통 메시는 위에서 이미 합쳐서, 겉 부품은 따로 한 덩어리로)
  if (!trailer) {
    const fz = (x, y) => frontZ(x, y), bw = W - 0.04;
    // 앞 범퍼: 짙은 회색 플라스틱 — 가운데 + 차체 곡면을 따라 뒤로 꺾인 양옆 (두껍게 튀어나오면 삽날처럼 보여서 얇게)
    D.add(GEO.box, BUMP, mx(0, 0.43, fz(0, 0.43) + 0.005, 0, 0, 0, W * 0.5, 0.2, 0.08));
    for (const sx of [1, -1]) { const x = sx * W * 0.365; D.add(GEO.box, BUMP, mx(x, 0.43, fz(x, 0.43) - 0.002, 0, sx * 0.2, 0, W * 0.25, 0.2, 0.08)); }
    for (const sx of [1, -1]) { // 안개등 (범퍼에 박힌 네모 렌즈)
      const x = sx * W * 0.365, z = fz(x, 0.43) + 0.04;
      D.add(GEO.box, MAT.black, mx(x, 0.43, z, 0, sx * 0.2, 0, 0.26, 0.1, 0.012));
      D.add(GEO.box, lights.head, mx(x, 0.43, z + 0.008, 0, sx * 0.2, 0, 0.19, 0.06, 0.012));
    }
    // 헤드램프 아래 은색 테 (렌즈는 가리지 않게 테만)
    if (!(spec.style === 'hb' && !country)) for (const sx of [1, -1]) { const x = sx * (W / 2 - 0.5); D.add(GEO.box, MAT.chrome, mx(x, hlY - 0.125, fz(x, hlY) + 0.006, 0, sx * -0.1, 0, 0.7, 0.012, 0.02)); }
    // 앞유리 아래 검은 받침 (와이퍼가 달린 자리)
    D.add(GEO.box, MAT.black, mx(0, wsBot - 0.05, fz(0, wsBot - 0.05) + 0.012, 0, 0, 0, W - 0.5, 0.07, 0.04));
  }
  // 뒤 범퍼 + 램프 틀 + 배기구
  D.add(GEO.box, BUMP, mx(0, 0.44, rearZ(0, 0.44) - 0.005, 0, 0, 0, W - 0.16, 0.2, 0.08));
  for (const sx of [1, -1]) D.add(GEO.box, MAT.black, mx(sx * (W / 2 - 0.3), 1.1, rearZ(sx * (W / 2 - 0.3), 1.1) + 0.012, 0, 0, 0, 0.27, 0.9, 0.04));
  if (!spec.ev) D.add(GEO.cyl, MAT.chrome, mx(W / 2 - 0.45, 0.27, rearZ(W / 2 - 0.45, 0.3) - 0.05, Math.PI / 2, 0, 0, 0.045, 0.16, 0.045));
  // 옆: 아래 고무 몰딩 (바퀴 · 문 자리는 비워요) · 창 위 빗물받이 · 주황 옆 표시등
  {
    const zs = L / 2 - crF - 0.05, ze = -(L / 2 - crR - 0.05), ar = r + 0.16, strip = (sx, za, zb) => { if (za - zb > 0.25) D.add(GEO.box, MAT.black, mx(sx * (W / 2 + 0.006), skirt + 0.05, (za + zb) / 2, 0, 0, 0, 0.022, 0.085, za - zb)); };
    strip(1, zs, zF + ar); strip(1, zF - ar, zR + ar); strip(1, zR - ar, ze); // 왼쪽 (문 없는 쪽)
    const fdB = fdC - doorW / 2 - 0.06;
    if (mdC !== null) { strip(-1, Math.min(fdB, zF - ar), mdC + doorW / 2 + 0.06); strip(-1, Math.min(mdC - doorW / 2 - 0.06, zR - ar), ze); } else { strip(-1, Math.min(fdB, zF - ar), zR + ar); strip(-1, zR - ar, ze); }
    if (!dd) for (const sx of [1, -1]) D.add(GEO.box, MAT.black, mx(sx * (W / 2 + 0.004), wTop + 0.075, sideZ, 0, 0, 0, 0.02, 0.03, sideL - 0.2));
    if (!lod) for (const sx of [1, -1]) for (const z of [zF - ar - 0.25, (zF + zR) / 2 - 0.4, zR - ar - 0.3]) if (sx > 0 || mdC === null || Math.abs(z - mdC) > doorW / 2 + 0.2) D.add(GEO.box, AMBER, mx(sx * (W / 2 + 0.008), 0.66, z, 0, 0, 0, 0.02, 0.045, 0.11));
  }
  D.build(body, { cast: true });

  // 번호판
  const pm = plateMat(opts.plate || randomPlate('bus'), 'bus');
  const pf = new THREE.Mesh(GEO.plane, pm); pf.scale.set(0.52, 0.11, 1); pf.position.set(0, 0.43, frontZ(0, 0.43) + 0.05); if (!trailer) body.add(pf);
  const pr = new THREE.Mesh(GEO.plane, pm); pr.scale.set(0.52, 0.11, 1); pr.position.set(-0.4, 0.62, rearZ(0.4, 0.62) - 0.02); pr.rotation.y = Math.PI; body.add(pr);
  obj.plates = [pf, pr];

  // 휠하우스 안쪽 (검은 바퀴 집) — 아치 너머로 하늘 · 바닥이 비쳐 보이던 문제
  {
    const WH = new Merger();
    const whM = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95 });
    for (const za of trailer ? [zR] : [zF, zR]) for (const sx of [1, -1]) {
      const tw = za === zR ? 0.56 : 0.3, inner = W / 2 - 0.33 - tw / 2 - 0.04; // 타이어 안쪽 면
      WH.add(GEO.box, whM, mx(sx * inner, r + 0.05, za, 0, 0, 0, 0.03, 2 * r + 0.1, 2 * r + 0.3));         // 안쪽 벽 (반대편이 비쳐 보이지 않게)
      WH.add(GEO.box, whM, mx(sx * (inner + W / 2) / 2, 2 * r + 0.13, za, 0, 0, 0, W / 2 - inner, 0.03, 2 * r + 0.3)); // 천장
    }
    WH.build(body);
  }
  // 바퀴: 앞 단륜, 뒤 복륜
  const wx = W / 2 - 0.33;
  addWheels(obj, group, [
    ...(trailer ? [] : [{ x: wx, z: zF, front: true, w: 0.3 }, { x: -wx, z: zF, front: true, w: 0.3 }]),
    { x: wx, z: zR, w: 0.56 }, { x: -wx, z: zR, w: 0.56 },
  ], r, 0.3, 'bus', lod);

  obj.wb = spec.wb;
  obj.floorY = floorY;
  obj.driverEye = new THREE.Vector3(W / 2 - 0.62, dFloor + 1.62, L / 2 - 1.32);
  obj.interiorEye = new THREE.Vector3(-0.2, (low ? floorY + 0.36 : floorY) + 1.55, -L / 2 + 1.4);
  obj.doorPos = { front: new THREE.Vector3(-W / 2, 0, fdC), rear: mdC !== null ? new THREE.Vector3(-W / 2, 0, mdC) : null };
  // 멀리 보이는 버스(간이 모델)에도 창 너머로 앉은 승객이 보이게
  if (lod) {
    const pg = new THREE.Group(); body.add(pg); obj._riders = pg;
    const figs = [];
    let k = 0;
    for (let z = L / 2 - 2.6; z > -L / 2 + 1.4 && figs.length < 14; z -= 0.85) for (const sd of [1, -1]) {
      const f = new THREE.Group();
      const t = new THREE.Mesh(GEO.box, RIDER_TOPS[(k++ * 7) % RIDER_TOPS.length]); t.scale.set(0.36, 0.5, 0.24); t.position.y = 0.3; f.add(t);
      const h = new THREE.Mesh(GEO.sph, RIDER_SKIN); h.scale.set(0.11, 0.13, 0.12); h.position.y = 0.68; f.add(h);
      const hr = new THREE.Mesh(GEO.sph, RIDER_HAIR); hr.scale.set(0.12, 0.08, 0.125); hr.position.set(0, 0.75, -0.01); f.add(hr);
      f.position.set(sd * (W / 2 - 0.45), (low && z < (mdC ?? -99) - doorW / 2 ? floorY + 0.36 : floorY) + 0.5, z);
      flattenSegments(f, []); f.visible = false; pg.add(f); figs.push(f);
    }
    const order = figs.map((f, i) => i).sort(() => Math.random() - 0.5);
    obj.setRiders = (n) => { order.forEach((i, j) => { figs[i].visible = j < n; }); };
    obj.setRiders(2 + Math.floor(Math.random() * 9));
  }
  obj.headPos = [new THREE.Vector3(0.9, hl, L / 2), new THREE.Vector3(-0.9, hl, L / 2)];
  if (lod && !opts.keepParts) flattenLod(obj, Object.values(obj.lights || {}).filter((m) => m && m.isMaterial), [...obj.doors.flatMap((d) => d.leaves), ...(obj.wheels || []).map((w) => w.pivot || w)].concat(obj._riders ? [obj._riders] : []));
  return obj;
}

// 🚕 택시 표시등 (지붕 위 갓): 글씨는 그림으로, 밤에도 환하게
let TAXI_TEX = null;
function addTaxiKit(obj) {
  if (!TAXI_TEX) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d');
    g.fillStyle = '#fff6c8'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#1d3f9a'; g.fillRect(0, 38, 128, 10);
    g.fillStyle = '#14275e'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 64, 20);
    TAXI_TEX = new THREE.CanvasTexture(c); TAXI_TEX.colorSpace = THREE.SRGBColorSpace;
  }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.15), new THREE.MeshBasicMaterial({ map: TAXI_TEX }));
  cap.position.set(0, obj.roofTop[0] + 0.075, obj.roofTop[1]);
  (obj.body || obj.group).add(cap); obj.taxi = cap;
}

// 🚚 1톤 트럭 (운전석이 앞바퀴 위에 있는 캡오버): 납작한 앞 얼굴 + 뒤 짐칸. kind: open(열린 짐칸) · tarp(천막) · box(탑차)
function buildTruck(spec, opts = {}) {
  const L = spec.len, W = spec.wid, H = spec.hei, lod = !!opts.lod, kind = opts.cargo || 'open';
  const paint = paintMat(opts.color || '#f2f2f0');
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const obj = { group, body, wheels: [], spec, isBus: false, doors: [], wipers: [], mirrors: [] };
  const lights = opts.lights || lightMats(lod); obj.lights = lights;
  const M = new Merger();
  const r = 0.3, zF = L / 2 - 1.0, zR = -L / 2 + 1.28, cabL = 1.62, cz0 = L / 2 - cabL, deck = 0.84, hw = W / 2;
  // 운전실: 옆모습을 그려서 가로로 밀어낸 덩어리 (앞유리는 뒤로 누움, 지붕 앞 모서리는 둥글게)
  {
    const sh = new THREE.Shape(), zf = L / 2, yw = 1.02, zt = zf - 0.36, yt = H - 0.02;
    sh.moveTo(cz0, 0.5); sh.lineTo(zF - 0.4, 0.5); sh.absarc(zF, 0.3, 0.4, Math.PI, 0, true); sh.lineTo(zf - 0.1, 0.36); sh.quadraticCurveTo(zf, 0.36, zf, 0.46);
    sh.lineTo(zf, yw - 0.06); sh.quadraticCurveTo(zf, yw, zf - 0.03, yw + 0.06); sh.lineTo(zt + 0.04, yt - 0.1); sh.quadraticCurveTo(zt, yt, zt - 0.1, yt); sh.lineTo(cz0 + 0.04, yt); sh.quadraticCurveTo(cz0, yt, cz0, yt - 0.04); sh.closePath();
    const d = W - 0.1, g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: lod ? 4 : 8 });
    g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); M.add(g, paint); g.dispose();
    // 앞유리 · 옆 유리 (짙은 유리판을 겉에 붙임)
    const wl = Math.hypot(zf - 0.03 - zt - 0.04, yt - 0.1 - yw - 0.06), wa = Math.atan2(zf - 0.03 - (zt + 0.04), yt - 0.1 - (yw + 0.06));
    M.add(GEO.box, MAT.glass, mx(0, (yw + 0.06 + yt - 0.1) / 2, (zf - 0.03 + zt + 0.04) / 2 + 0.012, -wa, 0, 0, W - 0.3, wl - 0.06, 0.02));
    for (const s of [1, -1]) {
      M.add(GEO.box, MAT.glass, mx(s * (hw - 0.012), (yw + 0.12 + yt - 0.14) / 2, (cz0 + 0.3 + zt - 0.12) / 2, 0, 0, 0, 0.02, yt - yw - 0.26, zt - 0.12 - cz0 - 0.3));
      M.add(GEO.box, MAT.trim, mx(s * (hw + 0.001), 0.95, cz0 + 0.18, 0, 0, 0, 0.012, 0.9, lod ? 0.02 : 0.012)); // 문 뒤 틈
      M.add(GEO.box, MAT.trim, mx(s * (hw + 0.001), 0.78, zt - 0.02, 0.35, 0, 0, 0.012, 0.56, lod ? 0.02 : 0.012)); // 문 앞 틈
      if (!lod) M.add(GEO.box, MAT.black, mx(s * (hw + 0.008), 1.0, cz0 + 0.34, 0, 0, 0, 0.02, 0.03, 0.14)); // 손잡이
      // 큰 사이드미러 (기둥 + 거울)
      M.add(GEO.box, MAT.black, mx(s * (hw + 0.1), 1.42, zf - 0.3, 0, 0, 0, 0.2, 0.025, 0.03));
      M.add(GEO.box, MAT.black, mx(s * (hw + 0.2), 1.36, zf - 0.3, 0, 0, 0, 0.05, 0.3, 0.14));
      M.add(GEO.box, s > 0 ? lights.indL : lights.indR, mx(s * (hw - 0.0), 0.86, zf - 0.34, 0, 0, 0, 0.03, 0.05, 0.1));
    }
    // 앞 얼굴: 검은 띠 그릴 · 네모 전조등 · 깜빡이 · 범퍼
    M.add(GEO.box, MAT.black, mx(0, 0.93, zf + 0.004, 0, 0, 0, W - 0.5, 0.09, 0.02));
    for (const s of [1, -1]) {
      M.add(GEO.box, MAT.black, mx(s * (hw - 0.3), 0.76, zf + 0.004, 0, 0, 0, 0.42, 0.17, 0.02));
      M.add(GEO.box, lights.head, mx(s * (hw - 0.33), 0.77, zf + 0.012, 0, 0, 0, 0.26, 0.12, 0.02));
      M.add(GEO.box, s > 0 ? lights.indL : lights.indR, mx(s * (hw - 0.15), 0.77, zf + 0.012, 0, 0, 0, 0.07, 0.12, 0.02));
    }
    M.add(GEO.box, MAT.trim, mx(0, 0.5, zf + 0.02, 0, 0, 0, W - 0.04, 0.2, 0.1));
    if (!lod) for (const s of [1, -1]) M.add(GEO.box, lights.head, mx(s * (hw - 0.3), 0.5, zf + 0.073, 0, 0, 0, 0.16, 0.06, 0.01)); // 안개등
    M.add(GEO.cyl, MAT.under, mx(0, 0.3, zF, 0, 0, Math.PI / 2, 0.37, W - 0.34, 0.37));
  }
  // 차대 · 짐칸 바닥 · 연료통 · 흙받이
  M.add(GEO.box, MAT.under, mx(0, 0.52, (cz0 - L / 2) / 2 + 0.05, 0, 0, 0, 0.9, 0.22, cz0 + L / 2 - 0.1));
  M.add(GEO.box, MAT.under, mx(0, 0.36, zR, 0, 0, 0, W - 0.5, 0.14, 0.16));
  if (!lod) { M.add(GEO.box, MAT.trim, mx(hw - 0.3, 0.5, (zR + cz0) / 2 + 0.2, 0, 0, 0, 0.3, 0.26, 0.7)); for (const s of [1, -1]) M.add(GEO.box, MAT.black, mx(s * (hw - 0.2), 0.42, zR - 0.42, 0, 0, 0, 0.3, 0.36, 0.02)); }
  const bz0 = -L / 2 + 0.03, bz1 = cz0 - 0.07, bl = bz1 - bz0, bm = (bz0 + bz1) / 2;
  M.add(GEO.box, MAT.trim, mx(0, deck - 0.05, bm, 0, 0, 0, W, 0.1, bl));
  if (kind === 'box') {
    // 탑차: 흰 상자 짐칸 (운전실보다 조금 높고 넓음)
    const bh = Math.max(1.55, H - deck + 0.32), wbx = cabMat(0xf1f2f0);
    M.add(GEO.box, wbx, mx(0, deck + bh / 2, bm, 0, 0, 0, W + 0.06, bh, bl));
    M.add(GEO.box, cabMat(0xb9bec4), mx(0, deck + 0.03, bm, 0, 0, 0, W + 0.08, 0.06, bl + 0.02));
    M.add(GEO.box, cabMat(0xb9bec4), mx(0, deck + bh - 0.02, bm, 0, 0, 0, W + 0.08, 0.04, bl + 0.02));
    M.add(GEO.box, cabMat(0x9aa0a6), mx(0, deck + bh / 2, bz0 - 0.004, 0, 0, 0, 0.03, bh - 0.12, 0.012)); // 뒷문 가운데 틈
    if (!lod) for (const s of [1, -1]) for (const y of [0.35, 0.65]) M.add(GEO.box, cabMat(0x7d838a), mx(s * 0.22, deck + bh * y, bz0 - 0.01, 0, 0, 0, 0.3, 0.02, 0.012));
  } else {
    // 짐칸 문짝 (옆 · 뒤 · 운전실 쪽 가림막)
    const gh = 0.38;
    for (const s of [1, -1]) M.add(GEO.box, paint, mx(s * (hw - 0.02), deck + gh / 2, bm, 0, 0, 0, 0.04, gh, bl));
    M.add(GEO.box, paint, mx(0, deck + gh / 2, bz0 + 0.02, 0, 0, 0, W, gh, 0.04));
    M.add(GEO.box, paint, mx(0, deck + gh / 2 + 0.1, bz1 - 0.02, 0, 0, 0, W, gh + 0.2, 0.04));
    if (!lod) { for (const s of [1, -1]) for (const z of [bz0 + bl * 0.33, bz0 + bl * 0.67]) M.add(GEO.box, MAT.trim, mx(s * (hw + 0.003), deck + gh / 2, z, 0, 0, 0, 0.012, gh, 0.05)); M.add(GEO.box, MAT.trim, mx(0, H - 0.25, bz1 - 0.02, 0, 0, 0, W - 0.1, 0.04, 0.05)); for (const s of [1, -1]) M.add(GEO.box, MAT.trim, mx(s * (hw - 0.08), (deck + gh + H - 0.25) / 2 + 0.1, bz1 - 0.02, 0, 0, 0, 0.04, H - 0.25 - deck - gh - 0.2, 0.05)); }
    if (kind === 'tarp') {
      // 천막 덮개 (가운데가 살짝 솟은 지붕)
      const th = 0.95, tm = cabMat(opts.tarp || 0x2f6b55);
      M.add(GEO.box, tm, mx(0, deck + gh + th / 2 - 0.02, bm - 0.02, 0, 0, 0, W - 0.02, th, bl - 0.1));
      M.add(GEO.box, tm, mx(0, deck + gh + th + 0.02, bm - 0.02, 0, 0, 0, W * 0.6, 0.1, bl - 0.1));
    } else {
      // 짐: 상자 몇 개 · 파란 통
      const brown = cabMat(0xa9835a), blue = cabMat(0x2f5fa8), n = (opts.seed || 0) % 3;
      M.add(GEO.box, brown, mx(-0.25, deck + 0.3, bz1 - 0.55, 0, 0.1, 0, 0.8, 0.6, 0.8));
      if (n !== 1) M.add(GEO.box, brown, mx(0.42, deck + 0.22, bz1 - 0.5, 0, -0.08, 0, 0.5, 0.44, 0.6));
      if (n === 2) { M.add(GEO.box, brown, mx(-0.1, deck + 0.25, bm - 0.3, 0, 0.3, 0, 0.7, 0.5, 0.6)); M.add(GEO.cyl8, blue, mx(0.45, deck + 0.3, bm - 0.2, 0, 0, 0, 0.2, 0.6, 0.2)); }
      if (n === 1) for (const x of [-0.4, 0, 0.4]) M.add(GEO.cyl8, blue, mx(x, deck + 0.32, bz1 - 0.45, 0, 0, 0, 0.19, 0.64, 0.19));
    }
  }
  // 뒤: 미등 · 깜빡이 · 후진등 · 범퍼 막대
  for (const s of [1, -1]) {
    M.add(GEO.box, MAT.black, mx(s * (hw - 0.22), 0.62, bz0 - 0.004, 0, 0, 0, 0.36, 0.14, 0.03));
    M.add(GEO.box, lights.tail, mx(s * (hw - 0.17), 0.62, bz0 - 0.016, 0, 0, 0, 0.18, 0.1, 0.02));
    M.add(GEO.box, s > 0 ? lights.indL : lights.indR, mx(s * (hw - 0.31), 0.62, bz0 - 0.016, 0, 0, 0, 0.09, 0.1, 0.02));
  }
  M.add(GEO.box, lights.rev, mx(0.36, 0.62, bz0 - 0.012, 0, 0, 0, 0.08, 0.06, 0.02));
  M.add(GEO.box, MAT.trim, mx(0, 0.44, bz0 + 0.0, 0, 0, 0, W - 0.2, 0.07, 0.07));
  M.build(body, { cast: !lod });
  const pm = plateMat(opts.plate || randomPlate('car'), 'car');
  const ga = GEO.plane.clone().applyMatrix4(mx(0, 0.5, L / 2 + 0.075, 0, 0, 0, 0.52, 0.11, 1)), gb = GEO.plane.clone().applyMatrix4(mx(-0.25, 0.62, bz0 - 0.03, 0, Math.PI, 0, 0.44, 0.1, 1));
  const pg = mergeGeometries([ga, gb], false); ga.dispose(); gb.dispose();
  const pl = new THREE.Mesh(pg, pm); body.add(pl); obj.plates = [pl];
  addWheels(obj, group, [
    { x: hw - 0.17, z: zF, front: true }, { x: -(hw - 0.17), z: zF, front: true },
    { x: hw - 0.24, z: zR, w: 0.36 }, { x: -(hw - 0.24), z: zR, w: 0.36 },
  ], r, 0.22, 'black', lod);
  obj.wb = zF - zR;
  obj.driverEye = new THREE.Vector3(W * 0.24, 1.55, L / 2 - 0.95); obj.defaultPitch = 0;
  obj.interiorEye = new THREE.Vector3(-W * 0.2, 1.5, L / 2 - 1.2);
  obj.mirrorPos = [new THREE.Vector3(hw + 0.2, 1.36, L / 2 - 0.3), new THREE.Vector3(-hw - 0.2, 1.36, L / 2 - 0.3)];
  obj.headPos = [new THREE.Vector3(0.5, 0.77, L / 2), new THREE.Vector3(-0.5, 0.77, L / 2)];
  group.traverse((o) => { if (o.isMesh && o.material !== MAT.glass) o.castShadow = !lod; });
  if (lod && !opts.keepParts) flattenLod(obj, [lights.tail, lights.head], [], `${spec.id}|${opts.color || ''}|${kind}|${opts.tarp || ''}|${(opts.seed || 0) % 3}`);
  return obj;
}

export function buildVehicle(spec, opts = {}) {
  const obj = spec.artic ? buildArtic(spec, opts) : spec.type === 'bus' ? buildBus(spec, opts) : spec.body === 'truck1' ? buildTruck(spec, opts) : buildCar(spec, opts);
  if (opts.school) addSchoolKit(obj, spec);
  if (opts.taxi && obj.roofTop) addTaxiKit(obj);
  return obj;
}
// 🚌 굴절버스: 앞칸(운전석 · 앞문 · 가운데문) + 주름 관절 + 뒤칸(뒷문 · 뒷바퀴). 뒤칸은 앞칸을 따라 꺾여요
function buildArtic(spec, opts) {
  const LF = spec.len, LR = spec.lenR || 6.2, J = 0.5; // J: 관절(주름) 반 길이
  const obj = buildBus(spec, opts);
  const tSpec = { ...spec, id: spec.id + '_t', len: LR, wb: 1.3, artic: false };
  const tr = buildBus(tSpec, { ...opts, trailer: true, lights: obj.lights });
  const pivot = new THREE.Group(); pivot.position.z = -LF / 2 - J; obj.body.add(pivot);
  tr.group.position.z = -J - LR / 2; pivot.add(tr.group);
  // 주름 관절 (검은 고무 주름 + 링)
  const H = spec.hei, W = spec.wid;
  const bel = new THREE.Mesh(GEO.box, MAT.black); bel.scale.set(W - 0.12, H - 0.45, 2 * J + 0.3); bel.position.y = 0.3 + (H - 0.45) / 2; pivot.add(bel);
  for (let k = -3; k <= 3; k++) { const rg = new THREE.Mesh(GEO.box, MAT.trim); rg.scale.set(W - 0.06, H - 0.4, 0.05); rg.position.set(0, bel.position.y, k * (J / 3.5)); pivot.add(rg); }
  for (const w of tr.wheels) obj.wheels.push(w);
  obj.trailer = tr; obj.articPivot = pivot;
  const ss = obj.setSign; if (ss && tr.setSign) { obj.setSign = (...x) => { ss(...x); tr.setSign(...x); }; tr.setSign(opts.route || '회송', opts.dest || '차고지', opts.routeColor || '#555'); }
  if (tr.lights !== obj.lights) obj.trailerLights = tr.lights;
  // 뒤칸 문은 가운데 문과 같이 열리고 닫혀요
  const upd = obj.updateDoors;
  let th = null, lx = 0, lz = 0;
  const Lt = J + LR / 2 + 1.3 * 0.5; // 관절 → 뒤칸 바퀴 거리 (대략)
  obj.updateDoors = (dt) => {
    upd(dt);
    const md = obj.doors[1] || obj.doors[0];
    for (const d of tr.doors) d.target = md ? md.target : 0;
    tr.updateDoors(dt);
    // 꺾임: 앞칸 방향을 뒤칸 방향이 따라가요 (트레일러 운동 방정식)
    const g = obj.group, hd = g.rotation.y, px = g.position.x, pz = g.position.z;
    if (th === null || !dt) { th = hd; lx = px; lz = pz; return; }
    const dx = px - lx, dz = pz - lz; lx = px; lz = pz;
    const step = Math.hypot(dx, dz);
    if (step > 30) { th = hd; return; } // 순간이동
    const fwd = dx * Math.sin(hd) + dz * Math.cos(hd);
    let rel = th - hd; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    rel += -(fwd / Lt) * Math.sin(rel) - 0; // 앞칸이 돈 만큼은 자동 반영(th 고정 기준)
    rel = Math.max(-0.65, Math.min(0.65, rel));
    th = hd + rel;
    pivot.rotation.y = rel;
  };
  // 돌 때 앞칸 방향이 바뀌면 th 는 그대로라 rel 이 생겨요 → 위 식으로 다시 펴짐
  return obj;
}
// 🚸 어린이 통학차량: 지붕 위 '어린이 보호차량' 표지 + 모서리 경광등 (주황 2 · 빨강 2, 서면 깜빡)
let SCHOOL_TEX = null;
function addSchoolKit(obj, spec) {
  if (!SCHOOL_TEX) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#d32020'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 58);
    g.fillStyle = '#d32020'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('어린이 보호차량', 128, 34);
    SCHOOL_TEX = new THREE.CanvasTexture(c); SCHOOL_TEX.colorSpace = THREE.SRGBColorSpace;
  }
  const top = spec.hei + 0.02, L = spec.len, Wd = spec.wid, k = new THREE.Group();
  const sm = new THREE.MeshBasicMaterial({ map: SCHOOL_TEX });
  const board = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.5, Wd * 0.75), 0.36, 0.06), [MAT_DARK(), MAT_DARK(), MAT_DARK(), MAT_DARK(), sm, sm]);
  board.position.set(0, top + 0.22, L * 0.38); k.add(board);
  const amb = new THREE.MeshBasicMaterial({ color: 0x553300 }), red = new THREE.MeshBasicMaterial({ color: 0x440000 });
  const lg = new THREE.BoxGeometry(0.22, 0.16, 0.16);
  for (const [x, z, m] of [[-1, 1, amb], [1, 1, amb], [-1, -1, red], [1, -1, red]]) { const l = new THREE.Mesh(lg, m); l.position.set(x * (Wd / 2 - 0.2), top + 0.08, z * (L / 2 - 0.35)); k.add(l); }
  (obj.body || obj.group).add(k);
  obj.school = { amb, red, on: false };
}
const MAT_DARK = (() => { let m = null; return () => m || (m = new THREE.MeshStandardMaterial({ color: 0x222428 })); })();
// 서 있을 때(아이 타고 내릴 때) 경광등 깜빡
export function schoolLamps(obj, stopped, t) {
  const S = obj.school; if (!S) return;
  const f = stopped ? Math.floor(t * 3) % 2 : -1;
  S.amb.color.setHex(f === 0 ? 0xffa000 : 0x553300); S.red.color.setHex(f === 1 ? 0xff2020 : 0x440000);
}

// ===== 보행자 =====
const RIDER_TOPS = ['#f4f4f2', '#2a63d4', '#d8383a', '#222428', '#6b8f5a', '#c9b79c', '#3b4a6b', '#e57a9a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
const RIDER_SKIN = new THREE.MeshStandardMaterial({ color: 0xe8c3a0, roughness: 0.7 });
const RIDER_HAIR = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.8 });
// 사람 (보행자 · 승객): 머리 · 머리카락 · 눈 · 팔 · 무릎이 굽는 다리 · 신발 · 가방
const pm = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const SKINS = ['#f1d0b5', '#e8c3a0', '#dcae88', '#c98e65'].map((c) => pm(c, 0.7));
const HAIRS = ['#14100c', '#1a1410', '#2e1d12', '#4a2c1a', '#7a5230', '#b8b2aa'].map((c) => pm(c, 0.8));
const TOPS = ['#f4f4f2', '#2a63d4', '#d8383a', '#22bfb0', '#f0bd1f', '#222428', '#8a5cc6', '#ee7d22', '#6b8f5a', '#c9b79c', '#3b4a6b', '#e57a9a', '#9aa5b1'].map((c) => pm(c));
const BOTS = ['#111214', '#1f2633', '#2d3e66', '#46505f', '#5b5f66', '#7a5c3a', '#c9c2b2', '#30343a'].map((c) => pm(c, 0.9));
const SHOES = ['#f2f2f2', '#111111', '#5a3b22', '#2a2f3a'].map((c) => pm(c, 0.6));
const BAGS = ['#1b1b1d', '#6b3e26', '#2a4b7c', '#b23a48'].map((c) => pm(c, 0.7));
const EYE = pm('#0d0d0f', 0.4);
const PMC = new Map(), pmC = (hex) => { let m = PMC.get(hex); if (!m) PMC.set(hex, (m = pm(hex))); return m; }; // 같은 색 재질은 하나만
const capsuleT = new THREE.CapsuleGeometry(0.19, 0.42, 4, 10);
const limbG = new THREE.CapsuleGeometry(0.055, 0.32, 3, 6);
const legG = new THREE.CapsuleGeometry(0.07, 0.34, 3, 6);
export function buildPed(seed = Math.random()) {
  // 🧍 손님 · 보행자: 어깨 → 허리 → 엉덩이로 이어지는 몸, 굽는 팔꿈치 · 무릎, 얼굴(눈 · 코 · 입), 머리 모양, 옷차림(평상복 · 교복 · 정장 · 어린이)
  let k = Math.floor(seed * 1e6) || 1;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const P = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
  const g = new THREE.Group();
  const add = (geo, mat, sx, sy, sz, x, y, z, par = g) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); par.add(m); return m; };
  const female = rnd() < 0.5, kid = rnd() < 0.08, old = !kid && rnd() < 0.15;
  const scale = kid ? 0.72 : (female ? 0.94 : 1.0) + (rnd() - 0.5) * 0.08;
  const style = kid ? 'kid' : rnd() < 0.14 ? 'student' : rnd() < 0.22 ? 'office' : 'casual';
  const sk = P(SKINS), shoe = P(SHOES);
  let top = P(TOPS), bot = P(BOTS);
  if (style === 'student') { top = TOPS[0]; bot = P([BOTS[1], BOTS[2], BOTS[3]]); }
  else if (style === 'office') { top = P([TOPS[5], TOPS[10], TOPS[12]]); bot = P([BOTS[0], BOTS[1], BOTS[3]]); }
  const hairM = old ? HAIRS[5] : P(HAIRS.slice(0, 5));
  // 🧣 겨울엔 패딩 · 목도리 · 털모자, 여름엔 반팔
  const sn = season(), cold = sn === 'winter', warm = sn === 'summer', coat = cold && rnd() < (style === 'student' ? 0.55 : 0.68) ? pmC([0x1d2126, 0x2a3448, 0x5a4636, 0x7d8288, 0xe9e4d8, 0x3f5a4a, 0x8a2f35, 0x22354f][Math.floor(rnd() * 8)]) : null;
  if (coat) top = coat;
  const shortSl = !cold && style !== 'office' && rnd() < (warm ? 0.7 : 0.3), skirt = female && style !== 'kid' && rnd() < 0.3, shorts = !cold && !skirt && !old && style === 'casual' && rnd() < (warm ? 0.24 : 0.08);
  const hq = !globalThis.__rkLite; // 태블릿: 팔꿈치는 따로 움직이지 않게 (그리기 횟수 아끼기)
  // 몸통: 가슴(어깨 쪽이 넓음) + 허리 + 엉덩이
  const shW = female ? 0.86 : 1.0;
  add(capsuleT, top, shW, 0.62, 0.6, 0, 1.3, 0).castShadow = true;                 // 가슴
  add(capsuleT, top, shW * 0.86, 0.42, 0.56, 0, 1.08, 0);                           // 허리
  add(GEO.sph, skirt ? top : bot, female ? 0.185 : 0.175, 0.12, 0.125, 0, 0.93, 0); // 엉덩이
  for (const sd of [1, -1]) add(GEO.sph, top, 0.075, 0.07, 0.075, sd * 0.19 * shW, 1.47, 0); // 둥근 어깨
  if (coat) { // 패딩: 도톰한 몸통 + (롱패딩이면) 무릎까지 + 누빔 줄
    const long = rnd() < 0.5; add(capsuleT, coat, shW * 1.06, 0.66, 0.7, 0, 1.27, 0); add(capsuleT, coat, shW * 0.98, long ? 0.9 : 0.5, 0.68, 0, long ? 0.86 : 1.02, 0);
    for (const y of [1.38, 1.24, 1.1]) add(GEO.box, coat, 0.36 * shW, 0.012, 0.262, 0, y, 0);
  }
  if (cold && rnd() < 0.3) add(GEO.cyl, pmC([0xc0392b, 0xe0a030, 0x4a6fa5, 0x8d9aa5, 0x6a8f5a][Math.floor(rnd() * 5)]), 0.092, 0.075, 0.092, 0, 1.55, 0.005); // 목도리
  // 옷 디테일: 열린 겉옷 안의 셔츠 · 교복 넥타이 · 정장 셔츠 깃
  if (coat) { /* 겉옷을 여며서 안이 안 보여요 */ } else if (style === 'office') { add(GEO.box, TOPS[0], 0.1, 0.3, 0.02, 0, 1.36, 0.113); add(GEO.box, P([pmC(0x8a1f2a), pmC(0x1f3a6a), pmC(0x2a2a2e)]), 0.035, 0.26, 0.025, 0, 1.34, 0.118); }
  else if (style === 'student') { add(GEO.box, pmC(0x8a1f2a), 0.04, 0.2, 0.022, 0, 1.38, 0.116); add(GEO.box, bot, 0.3, 0.03, 0.2, 0, 1.0, 0); }
  else if (rnd() < 0.35) add(GEO.box, P(TOPS), 0.13, 0.5, 0.02, 0, 1.25, 0.112);
  // 목 · 머리 · 얼굴
  add(GEO.cyl8, sk, 0.052, 0.09, 0.052, 0, 1.545, 0);
  const head = add(GEO.sph, sk, 0.116, 0.136, 0.126, 0, 1.68, 0); head.castShadow = true;
  for (const sx of [-0.043, 0.043]) { add(GEO.sph, EYE, 0.013, 0.015, 0.012, sx, 1.695, 0.112); add(GEO.sph, sk, 0.022, 0.03, 0.012, sx * 2.7, 1.68, 0.0); }
  add(GEO.sph, sk, 0.016, 0.02, 0.02, 0, 1.662, 0.124);                               // 코
  const mask = rnd() < 0.16, glasses = !mask && rnd() < 0.18;
  if (mask) add(GEO.box, pmC(rnd() < 0.7 ? 0xf2f4f6 : 0x23262b), 0.15, 0.075, 0.05, 0, 1.635, 0.095);
  else add(GEO.box, pmC(0x8a4a44), 0.04, 0.008, 0.01, 0, 1.626, 0.118);               // 입
  if (glasses) { add(GEO.box, EYE, 0.2, 0.012, 0.012, 0, 1.697, 0.118); for (const sx of [-0.045, 0.045]) add(GEO.box, EYE, 0.06, 0.045, 0.008, sx, 1.695, 0.122); }
  // 머리 모양
  const hs = rnd();
  add(GEO.sph, hairM, 0.126, 0.1, 0.134, 0, 1.745, -0.014);
  if (female && hs < 0.34) { add(capsuleT, hairM, 0.6, 0.42, 0.3, 0, 1.56, -0.085); }                         // 긴 머리
  else if (female && hs < 0.62) { add(GEO.sph, hairM, 0.132, 0.12, 0.12, 0, 1.67, -0.05); }                   // 단발
  else if (female && hs < 0.82) { add(GEO.sph, hairM, 0.05, 0.05, 0.05, 0, 1.76, -0.135); add(capsuleT, hairM, 0.16, 0.26, 0.16, 0, 1.6, -0.16); } // 묶은 머리
  else if (female) add(GEO.sph, hairM, 0.06, 0.06, 0.06, 0, 1.8, -0.1);                                       // 올림 머리
  else if (hs < 0.4) add(GEO.box, hairM, 0.2, 0.035, 0.06, 0.01, 1.765, 0.095);                                // 앞머리
  if (style === 'kid') { add(GEO.cyl, pmC(0xf2c21a), 0.135, 0.06, 0.135, 0, 1.785, 0); add(GEO.box, pmC(0xf2c21a), 0.2, 0.014, 0.13, 0, 1.762, 0.11); } // 노란 모자
  else if (cold && rnd() < 0.22) { const cm = pmC([0x23262b, 0x7c2f36, 0x3a4d68, 0xcfc8b8][Math.floor(rnd() * 4)]); add(GEO.sph, cm, 0.137, 0.105, 0.143, 0, 1.755, -0.004); add(GEO.cyl, cm, 0.134, 0.04, 0.138, 0, 1.735, 0); add(GEO.sph, cm, 0.032, 0.032, 0.032, 0, 1.862, 0); } // 털모자
  else if (!female && hs > 0.82) { const cm = P(TOPS); add(GEO.cyl, cm, 0.128, 0.065, 0.128, 0, 1.78, 0); add(GEO.box, cm, 0.17, 0.014, 0.12, 0, 1.76, 0.12); } // 야구 모자
  else if (old && hs > 0.5) { const hm = pmC(0xc9b79c); add(GEO.cyl, hm, 0.12, 0.07, 0.12, 0, 1.79, 0); add(GEO.cyl, hm, 0.19, 0.012, 0.19, 0, 1.762, 0); } // 챙 모자
  // 팔: 어깨 → 팔꿈치 → 손 (반팔이면 아래팔은 살색)
  const arms = [], elbows = [];
  for (const sd of [1, -1]) {
    const ar = new THREE.Group(); ar.position.set(sd * (0.225 * shW + 0.02), 1.46, 0);
    add(limbG, top, 1, 0.72, 1, 0, -0.13, 0, ar);
    const el = hq ? new THREE.Group() : ar; if (hq) { el.position.y = -0.27; ar.add(el); elbows.push(el); }
    const y0 = hq ? 0 : -0.27;
    add(limbG, shortSl ? sk : top, 0.86, 0.66, 0.86, 0, y0 - 0.12, 0.004, el);
    add(GEO.sph, sk, 0.044, 0.055, 0.04, 0, y0 - 0.26, 0.006, el);
    ar.rotation.z = sd * 0.07; g.add(ar); arms.push(ar);
  }
  // 다리: 엉덩이 → 무릎 → 발 (앉으면 굽힘). 반바지 · 치마면 종아리는 살색
  const legs = [], knees = [], bare = skirt || shorts, legM = cold ? pmC(0x26262c) : sk; // 겨울 치마엔 까만 타이츠
  for (const sd of [1, -1]) {
    const hip = new THREE.Group(); hip.position.set(sd * 0.088, 0.88, 0);
    const th = add(legG, skirt ? legM : bot, 1.14, 1, 1.14, 0, -0.21, 0, hip); th.castShadow = true;
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    add(legG, bare ? legM : bot, 0.88, 1, 0.88, 0, -0.2, 0, knee);
    add(GEO.box, shoe, 0.1, 0.075, 0.2, 0, -0.42, 0.03, knee); add(GEO.sph, shoe, 0.052, 0.04, 0.07, 0, -0.425, 0.13, knee);
    g.add(hip); legs.push(hip); knees.push(knee);
  }
  if (skirt) add(GEO.cyl, bot, 0.215, 0.36, 0.17, 0, 0.76, 0);
  // 가방: 책가방(끈 포함) · 어깨 가방 · 서류 가방
  const bag = rnd(), bm = P(BAGS);
  if (bag < (style === 'student' || style === 'kid' ? 0.85 : 0.22)) {
    add(capsuleT, bm, 0.66, 0.4, 0.46, 0, 1.23, -0.185);
    for (const sx of [-0.1, 0.1]) add(GEO.box, bm, 0.035, 0.36, 0.02, sx * shW, 1.31, 0.112);
  } else if (bag < 0.45) { add(GEO.box, bm, 0.07, 0.2, 0.26, 0.26 * shW, 0.98, 0.02); const st = add(GEO.box, bm, 0.025, 0.62, 0.02, 0.06, 1.24, 0.118); st.rotation.z = 0.62; }
  else if (style === 'office' && bag < 0.75) add(GEO.box, bm, 0.06, 0.24, 0.34, -0.29, 0.74, 0.03);
  g.scale.setScalar(scale);
  g.userData.legs = legs; g.userData.knees = knees; g.userData.arms = arms; if (hq) g.userData.elbows = elbows;
  flattenSegments(g, [...legs, ...arms, ...knees, ...elbows]);
  return g;
}
export function animPed(p, phase, moving) {
  const u = p.userData;
  if (u.seated) return;
  const a = moving ? Math.sin(phase) * 0.5 : 0;
  u.legs[0].rotation.x = a; u.legs[1].rotation.x = -a;
  if (u.knees) { u.knees[0].rotation.x = moving ? Math.max(0, -Math.sin(phase)) * 0.6 : 0; u.knees[1].rotation.x = moving ? Math.max(0, Math.sin(phase)) * 0.6 : 0; }
  if (u.arms) { u.arms[0].rotation.x = -a * 0.8; u.arms[1].rotation.x = a * 0.8; }
  if (u.elbows) { u.elbows[0].rotation.x = moving ? -0.25 - Math.max(0, a) * 0.6 : -0.08; u.elbows[1].rotation.x = moving ? -0.25 - Math.max(0, -a) * 0.6 : -0.08; }
  if (u.hq) { const b = moving ? Math.abs(Math.cos(phase)) * 0.035 : Math.sin(performance.now() / 900) * 0.004; for (const k of ['torso', 'head']) if (u[k]) u[k].position.y = (k === 'torso' ? 0.88 : 1.74) + b; for (const h of u.legs) h.position.y = 0.88 + b * 0.6; for (const r of u.arms) r.position.y = 1.44 + b; }
}
// 앉은 자세 (버스 좌석): 엉덩이 높이 = 사람 바닥에서 0.88
export function holdPed(p, on = true) { // 서서 천장 손잡이 잡기
  const u = p.userData; if (!u.arms || !u.arms.length) return; const a = u.arms[u.holdArm ?? (u.holdArm = Math.random() < 0.5 ? 0 : 1)];
  a.rotation.x = on ? -2.95 : 0; a.rotation.z = on ? (u.holdArm ? -0.12 : 0.12) : 0;
}
export function sitPed(p, on = true) {
  const u = p.userData; u.seated = on;
  for (const h of u.legs) h.rotation.x = on ? -1.45 : 0;
  for (const k of u.knees || []) k.rotation.x = on ? 1.45 : 0;
  for (const a of u.arms || []) a.rotation.x = on ? -0.5 : 0;
  for (const e of u.elbows || []) e.rotation.x = on ? -1.0 : -0.08; // 앉으면 손을 무릎 위에
}

// ===== 내 캐릭터 =====
export const AVATAR_OPTS = {
  skin: ['#f1d0b5', '#e3b48f', '#c98e65'],
  hair: ['#1a1410', '#4a2c1a', '#8a5a2b', '#d9b26a', '#2b3a8a'],
  style: [['short', '짧은 머리'], ['long', '긴 머리'], ['cap', '모자']],
  top: ['#f4f4f2', '#2a63d4', '#d8383a', '#22bfb0', '#f0bd1f', '#222428', '#8a5cc6', '#ee7d22'],
  bottom: ['#111214', '#2d3e66', '#5b5f66', '#7a5c3a', '#e6e2da'],
};
export function buildAvatar(o = {}) {
  // 내 캐릭터 (고품질): 둥근 몸통 · 어깨 · 팔꿈치 · 무릎 관절 · 얼굴(눈 · 눈썹 · 코 · 입 · 귀) · 머리 모양 · 옷 주름선
  const M = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const sk = M(o.skin || '#f1d0b5', 0.65), hairM = M(o.hair || '#1a1410', 0.7), topM = M(o.top || '#f4f4f2', 0.85), botM = M(o.bottom || '#111214', 0.9);
  const shoeM = M('#f2f2f2', 0.5), soleM = M('#2a2a2a', 0.8), eyeW = M('#ffffff', 0.3), pupil = M('#1a1410', 0.3), lip = M('#c46a5a', 0.6);
  const trimM = M(new THREE.Color(o.top || '#f4f4f2').multiplyScalar(0.8), 0.85);
  const cap = (r, h, mat, seg = 12) => new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 6, seg), mat);
  const g = new THREE.Group();
  // 몸통: 가슴이 넓고 허리가 잘록한 회전체
  const prof = [[0.0, 0.0], [0.17, 0.0], [0.175, 0.08], [0.16, 0.2], [0.18, 0.36], [0.21, 0.5], [0.215, 0.58], [0.19, 0.64], [0.07, 0.69], [0, 0.69]].map(([x, y]) => new THREE.Vector2(x, y));
  const torsoG = new THREE.LatheGeometry(prof, 20); const torso = new THREE.Mesh(torsoG, topM); torso.scale.set(1, 1, 0.72); torso.position.y = 0.88; g.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.05, 20), M('#2a2420', 0.5)); belt.scale.z = 0.72; belt.position.y = 0.9; g.add(belt);
  const hipsG = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), botM); hipsG.scale.set(1, 0.55, 0.75); hipsG.position.y = 0.9; g.add(hipsG);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 16), trimM); collar.rotation.x = Math.PI / 2; collar.position.y = 1.56; g.add(collar);
  // 목 · 머리
  const neck = cap(0.055, 0.06, sk); neck.position.y = 1.6; g.add(neck);
  const headG = new THREE.Group(); headG.position.y = 1.74; g.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), sk); head.scale.set(0.112, 0.135, 0.122); headG.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), sk); jaw.scale.set(0.09, 0.07, 0.1); jaw.position.set(0, -0.07, 0.015); headG.add(jaw);
  for (const sx of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), eyeW); ew.scale.set(0.02, 0.014, 0.01); ew.position.set(sx * 0.042, 0.01, 0.112); headG.add(ew);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), pupil); pu.scale.set(0.009, 0.011, 0.006); pu.position.set(sx * 0.042, 0.009, 0.12); headG.add(pu);
    const br = new THREE.Mesh(GEO.box, hairM); br.scale.set(0.038, 0.008, 0.01); br.position.set(sx * 0.043, 0.04, 0.115); br.rotation.z = sx * -0.12; headG.add(br);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), sk); ear.scale.set(0.014, 0.03, 0.022); ear.position.set(sx * 0.112, 0.0, 0.0); headG.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), sk); nose.rotation.x = Math.PI / 2 - 0.3; nose.position.set(0, -0.02, 0.128); headG.add(nose);
  const mouth = new THREE.Mesh(GEO.box, lip); mouth.scale.set(0.034, 0.007, 0.006); mouth.position.set(0, -0.062, 0.113); headG.add(mouth);
  // 머리카락: 정수리 덮개 + 앞머리 (+ 긴 머리 / 모자)
  const st = o.style || 'short';
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM); hairTop.scale.set(0.12, 0.145, 0.13); hairTop.position.set(0, 0.012, -0.006); headG.add(hairTop);
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12, Math.PI * 0.25, Math.PI * 1.5, Math.PI * 0.4, Math.PI * 0.35), hairM); back.scale.set(0.118, 0.14, 0.128); back.rotation.y = Math.PI; headG.add(back);
  const fringe = new THREE.Mesh(GEO.box, hairM); fringe.scale.set(0.17, 0.035, 0.03); fringe.position.set(0, 0.085, 0.1); fringe.rotation.x = -0.35; headG.add(fringe);
  if (st === 'long') { const lh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 12), hairM); lh.scale.set(1.15, 1, 0.5); lh.position.set(0, -0.12, -0.07); headG.add(lh); }
  if (st === 'cap') {
    const cm = M(o.hair === '#2b3a8a' ? '#d8383a' : '#2b3a8a', 0.6);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), cm); c1.scale.set(0.125, 0.11, 0.135); c1.position.y = 0.035; headG.add(c1);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), cm); brim.position.set(0, 0.04, 0.11); brim.scale.z = 1.1; headG.add(brim);
  }
  // 팔: 어깨 → 팔꿈치 → 손 (반팔 소매)
  const arms = [], elbows = [];
  for (const sd of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(sd * 0.235, 1.44, 0);
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), topM); sh.add(delt);
    const sleeve = cap(0.062, 0.12, topM); sleeve.position.y = -0.1; sh.add(sleeve);
    const up = cap(0.048, 0.18, sk); up.position.y = -0.17; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
    const fo = cap(0.043, 0.18, sk); fo.position.y = -0.12; el.add(fo);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), sk); hand.scale.set(0.042, 0.06, 0.03); hand.position.y = -0.27; el.add(hand);
    sh.rotation.z = sd * 0.07; g.add(sh); arms.push(sh); elbows.push(el);
  }
  // 다리: 엉덩이 → 무릎 → 신발
  const legs = [], knees = [];
  for (const sd of [1, -1]) {
    const hip = new THREE.Group(); hip.position.set(sd * 0.088, 0.88, 0);
    const th = cap(0.075, 0.28, botM); th.position.y = -0.2; hip.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    const cf = cap(0.062, 0.28, botM); cf.position.y = -0.19; knee.add(cf);
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, 4, 10), shoeM); shoe.rotation.x = Math.PI / 2; shoe.scale.set(1, 1, 0.75); shoe.position.set(0, -0.41, 0.05); knee.add(shoe);
    const sole = new THREE.Mesh(GEO.box, soleM); sole.scale.set(0.11, 0.02, 0.26); sole.position.set(0, -0.445, 0.05); knee.add(sole);
    g.add(hip); legs.push(hip); knees.push(knee);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  g.userData.legs = legs; g.userData.knees = knees; g.userData.arms = arms; g.userData.elbows = elbows; g.userData.torso = torso; g.userData.head = headG; g.userData.hq = true;
  return g;
}

// ===== 전동열차 (가상의 한빛선) =====
export function buildTrain(nCars = 5) {
  const group = new THREE.Group();
  const CL = 21, gap = 0.6, Wd = 3.1;
  const white = paintMat('#f1f3f4'), blue = paintMat('#1f6fc2'), teal = paintMat('#22bfb0');
  const headM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 2.5 });
  const tailM = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff2020, emissiveIntensity: 1.5 });
  const total = nCars * CL + (nCars - 1) * gap;
  const cars = [];
  for (let i = 0; i < nCars; i++) {
    const M = new Merger();
    const zc = total / 2 - CL / 2 - i * (CL + gap);
    const cab = i === 0 || i === nCars - 1;
    const dir = i === 0 ? 1 : -1;
    const bodyL = cab ? CL - 4.5 : CL;
    const bz = cab ? zc - dir * 2.25 : zc;
    M.add(GEO.box, white, mx(0, 2.3, bz, 0, 0, 0, Wd, 2.6, bodyL));
    M.add(GEO.box, MAT.black, mx(0, 3.0, bz, 0, 0, 0, Wd + 0.02, 0.75, bodyL - 1));
    M.add(GEO.box, blue, mx(0, 2.45, bz, 0, 0, 0, Wd + 0.03, 0.18, bodyL));
    M.add(GEO.box, teal, mx(0, 1.35, bz, 0, 0, 0, Wd + 0.03, 0.14, bodyL));
    M.add(GEO.box, white, mx(0, 3.75, bz, 0, 0, 0, Wd - 0.3, 0.3, bodyL));
    for (const dz of [-CL / 4, CL / 4]) for (const s of [1, -1]) M.add(GEO.box, MAT.trim, mx(s * (Wd / 2 + 0.02), 2.15, zc + dz, 0, 0, 0, 0.03, 2.1, 1.3));
    for (const dz of [-(CL / 2 - 3.5), CL / 2 - 3.5]) M.add(GEO.box, MAT.under, mx(0, 0.85, zc + dz, 0, 0, 0, 2.5, 0.8, 3.2));
    M.add(GEO.box, MAT.under, mx(0, 0.95, zc, 0, 0, 0, Wd - 0.4, 0.3, CL - 1));
    if (cab) {
      // 앞코: 옆모습을 그려서 폭 방향으로 밀어냄
      const s = new THREE.Shape();
      s.moveTo(0, 1.0); s.lineTo(3.6, 1.0); s.quadraticCurveTo(4.6, 1.2, 4.5, 1.9); s.quadraticCurveTo(3.8, 3.7, 0, 3.9); s.lineTo(0, 1.0);
      const g = new THREE.ExtrudeGeometry(s, { depth: Wd - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2, curveSegments: 8 });
      g.translate(0, 0, -(Wd - 0.2) / 2); g.rotateY(-Math.PI / 2);
      if (dir < 0) g.rotateY(Math.PI);
      g.translate(0, 0, zc + dir * (CL / 2 - 4.5));
      M.add(g, white);
      const w = new THREE.Shape();
      w.moveTo(0.6, 3.0); w.lineTo(3.2, 2.55); w.quadraticCurveTo(2.6, 3.4, 0.6, 3.6); w.lineTo(0.6, 3.0);
      const wg = new THREE.ExtrudeGeometry(w, { depth: Wd - 0.5, bevelEnabled: false });
      wg.translate(0, 0, -(Wd - 0.5) / 2); wg.scale(1, 1, 1); wg.rotateY(-Math.PI / 2);
      if (dir < 0) wg.rotateY(Math.PI);
      wg.translate(0, 0.02, zc + dir * (CL / 2 - 4.5));
      M.add(wg, MAT.black);
      for (const sx of [0.9, -0.9]) {
        M.add(GEO.box, headM, mx(sx, 1.5, zc + dir * (CL / 2 - 0.1), 0, 0, 0, 0.5, 0.14, 0.1));
        M.add(GEO.box, tailM, mx(sx * 1.2, 1.25, zc + dir * (CL / 2 - 0.05), 0, 0, 0, 0.2, 0.1, 0.1));
      }
    }
    if (i === 1) { // 팬터그래프
      M.add(GEO.box, MAT.trim, mx(0, 4.25, zc, 0.5, 0, 0, 0.06, 0.06, 1.6));
      M.add(GEO.box, MAT.trim, mx(0, 4.25, zc + 0.7, -0.5, 0, 0, 0.06, 0.06, 1.6));
      M.add(GEO.box, MAT.trim, mx(0, 4.62, zc + 0.35, 0, 0, 0, 1.4, 0.05, 0.1));
    }
    const cg = new THREE.Group();
    M.build(cg, { cast: true });
    for (const m of cg.children) m.position.z -= zc;
    cg.userData.zc = zc;
    group.add(cg); cars.push(cg);
  }
  return { group, length: total, cars, CL, gap };
}
