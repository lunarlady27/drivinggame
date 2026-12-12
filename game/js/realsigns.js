// 🏪 실제 가게 · 관공서 간판: 오픈스트리트맵에 있는 진짜 이름(다이소 · 올리브영 · 교육청 · 행정복지센터 · 은행 …)을
// 그 자리 길가 건물 1층 높이에 달아요. 태블릿이 느려지지 않게 가까운 곳(약 200m)만, 간판 수를 정해 두고 돌려 써요.
// 로고나 회사 모양은 쓰지 않고 이름 글자만 (지도처럼)
import * as THREE from 'three';
import { edgesNear } from './roadnet.js';
import { W } from './world.js';
import { groundY } from './world.js';
import { loadData } from './dataload.js';

const STY = {
  shop: { bg: '#ffffff', fg: '#1d2430', band: '#e0473a', icon: '🛍️' },
  food: { bg: '#fff4e2', fg: '#4a2a10', band: '#f08a24', icon: '🍽️' },
  cafe: { bg: '#2d2420', fg: '#f6eadb', band: '#b07a4a', icon: '☕' },
  bank: { bg: '#163a6e', fg: '#ffffff', band: '#f2c230', icon: '🏦' },
  gov: { bg: '#123a5e', fg: '#ffffff', band: '#3fa3d6', icon: '🏛️' },
  med: { bg: '#ffffff', fg: '#0c5e3a', band: '#21a366', icon: '🏥' },
  edu: { bg: '#f3f6ff', fg: '#1b3a8a', band: '#3d6fd8', icon: '🏫' },
  hotel: { bg: '#2a1f3d', fg: '#ffe9b8', band: '#c79a3c', icon: '🛏️' },
  fuel: { bg: '#ffffff', fg: '#1d2430', band: '#2b8a3e', icon: '⛽' },
};
let P = null, grid = null, scene = null, MAX = 16, pool = [], texCache = new Map(), tick = 0, place = new Map();
const CELL = 120;
const key = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);

function tex(name, cat) {
  const k = cat + '|' + name; let t = texCache.get(k);
  if (t) { texCache.delete(k); texCache.set(k, t); return t; }
  const S = STY[cat] || STY.shop, cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = S.bg; g.fillRect(0, 0, 512, 128);
  g.fillStyle = S.band; g.fillRect(0, 0, 512, 14); g.fillRect(0, 114, 512, 14);
  g.font = '60px sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(S.icon, 14, 66);
  let fs = 64; g.font = `900 ${fs}px "Noto Sans KR", sans-serif`;
  while (g.measureText(name).width > 400 && fs > 26) { fs -= 4; g.font = `900 ${fs}px "Noto Sans KR", sans-serif`; }
  g.fillStyle = S.fg; g.textAlign = 'center'; g.fillText(name, 296, 68);
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(k, t);
  if (texCache.size > 48) { const [k0, t0] = texCache.entries().next().value; if (!pool.some((s) => s.mesh.material.map === t0)) { t0.dispose(); texCache.delete(k0); } }
  return t;
}
// 간판 자리: 가장 가까운 길(고가 · 고속도로 빼고) 쪽 건물 선, 1층 위
function spotOf(q) {
  const id = q[0] + q[2] + q[3]; if (place.has(id)) return place.get(id);
  const [, , x, z] = q; let best = null, bd = 75;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const e of edgesNear(x + dx * 60, z + dz * 60)) {
    if (e.elevated || e.ramp || e.kind === 'highway' || e.kind === 'ic' || e.len < 8) continue;
    const s = Math.max(0, Math.min(e.len, (x - e.a.x) * e.dir.x + (z - e.a.z) * e.dir.z));
    const px = e.a.x + e.dir.x * s, pz = e.a.z + e.dir.z * s, d = Math.hypot(px - x, pz - z);
    if (d < bd) { bd = d; best = { e, s, px, pz }; }
  }
  let r = null;
  if (best) {
    const { e, s, px, pz } = best, nx = -e.dir.z, nz = e.dir.x;
    const side = Math.sign((x - px) * nx + (z - pz) * nz) || 1;
    const off = Math.min(bd, (e.hw || 4) + (e.kind === 'alley' ? 0.8 : e.osm >= 4 ? 2.6 : 3.6) + 0.5);
    const sx = px + nx * side * off, sz = pz + nz * side * off;
    let y0 = 0; try { y0 = groundY(sx, sz) || 0; } catch (err) { /* 무시 */ }
    r = { x: sx, z: sz, y: y0 + 3.9, ry: Math.atan2(-nx * side, -nz * side), s };
  }
  place.set(id, r); return r;
}
function sign() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: false }));
  m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 2; scene.add(m);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x30343a }));
  back.rotation.y = Math.PI; back.position.z = -0.02; m.add(back);
  return { mesh: m, q: null };
}
export async function initRealSigns(sc, lite) {
  scene = sc; MAX = lite ? 12 : 18;
  if (W.custom) return 0;
  try { P = await loadData('gjpoi'); } catch (e) { console.warn('poi', e); return 0; }
  grid = new Map();
  for (const q of P) { const k = key(q[2], q[3]); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(q); }
  W.realPois = P;
  return P.length;
}
// 가까운 실제 가게를 찾아 간판을 옮겨 달아요 (0.5초마다)
export function updateRealSigns(dt, px, pz) {
  if (!grid || !scene) return;
  if ((tick -= dt) > 0) return; tick = 0.5;
  const R = 210, near = [];
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (const q of grid.get(key(px + dx * CELL, pz + dz * CELL)) || []) {
    const d = Math.hypot(q[2] - px, q[3] - pz); if (d < R) near.push([d, q]);
  }
  near.sort((a, b) => a[0] - b[0]);
  // 같은 자리에 겹치면 위층으로 쌓아요 (한국 건물처럼 층마다 간판) — 4층까지
  const want = [], lvl = new Map(), placed = [];
  for (const [, q] of near) {
    if (want.length >= MAX) break;
    const sp = spotOf(q); if (!sp) continue;
    const w = Math.max(3, Math.min(9, 1.4 + q[0].length * 0.62));
    let L = 0;
    for (const o of placed) if (Math.abs(o.ry - sp.ry) < 0.3 && Math.hypot(o.x - sp.x, o.z - sp.z) < (o.w + w) / 2 + 0.6) L = Math.max(L, o.L + 1);
    if (L > 3) continue;
    placed.push({ x: sp.x, z: sp.z, ry: sp.ry, w, L }); lvl.set(q, L); want.push(q);
  }
  const keep = new Set(want);
  for (const s of pool) if (s.q && !keep.has(s.q)) { s.q = null; s.mesh.visible = false; }
  for (const q of want) {
    const cur = pool.find((s) => s.q === q);
    if (cur) { const y = spotOf(q).y + (lvl.get(q) || 0) * 3.1; if (Math.abs(cur.mesh.position.y - y) > 0.01) { cur.mesh.position.y = y; cur.mesh.updateMatrix(); } continue; }
    let s = pool.find((p) => !p.q); if (!s) { if (pool.length >= MAX) break; s = sign(); pool.push(s); }
    const sp = spotOf(q), name = q[0], w = Math.max(3, Math.min(9, 1.4 + name.length * 0.62));
    s.q = q; s.mesh.material.map = tex(name, q[1]); s.mesh.material.needsUpdate = true;
    s.mesh.position.set(sp.x, sp.y + (lvl.get(q) || 0) * 3.1, sp.z); s.mesh.rotation.set(0, sp.ry, 0); s.mesh.scale.set(w, w / 4, 1); s.mesh.updateMatrix(); s.mesh.visible = true;
  }
}
// 이름으로 찾기 (내비 검색용)
export function findRealPoi(text) {
  if (!P || !text) return [];
  const t = text.trim(); if (t.length < 2) return [];
  return P.filter((q) => q[0].includes(t)).slice(0, 30).map((q) => ({ name: q[0], cat: q[1], x: q[2], z: q[3] }));
}
