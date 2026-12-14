// 🏙️ 태블릿 바깥 고리 (내 동네 3.5km 밖 ~ 6km): 건물 · 작은 길을 아주 가볍게 세워서 빈 들판처럼 보이지 않게
// - 창문 무늬 한 장 + 꼭짓점 색 (조명 계산 없음 → 빠름), 1.5km 칸마다 한 덩어리 (안 보이는 칸은 안 그림)
// - 건물에는 부딪히는 상자도 붙여요
import * as THREE from 'three';

let WIN_TEX = null;
function winTex() {
  if (WIN_TEX) return WIN_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#4a5866'; g.fillRect(14, 16, 36, 30);
  g.fillStyle = '#6f8092'; g.fillRect(14, 16, 36, 8); // 유리 위쪽 하늘빛
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 56, 64, 8); // 층 사이 띠
  WIN_TEX = new THREE.CanvasTexture(c); WIN_TEX.wrapS = WIN_TEX.wrapT = THREE.RepeatWrapping; WIN_TEX.anisotropy = 2;
  return WIN_TEX;
}
const hr = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const SMALL = [0xb8664c, 0xc47a5a, 0xd9c6a8, 0xe6dccb, 0xcbb593, 0xbfc3c4, 0x9e7d68, 0xe9e4da, 0xd6cfc2];
const SHOP = [0xe8e2d6, 0xd7dde3, 0xcfd6dc, 0xefe7d6, 0xc9cfd4, 0xe0d4c0];
const APT = [0xf2efe8, 0xe8e4da, 0xf5f1e6, 0xdfe6ea, 0xeae2d2];
const FACT = [0xc9ced3, 0xb9c4cc, 0xdcd8cc];
const LX = 0.55, LZ = 0.35; // 햇빛 방향 (벽 밝기)

export function buildFarRing(scene, ring, opts) {
  const { groundY, addOBox, W } = opts;
  const T = 1500, tiles = new Map();
  const tileOf = (x, z) => {
    const k = Math.floor(x / T) + ',' + Math.floor(z / T);
    let t = tiles.get(k);
    if (!t) { t = { w: { p: [], u: [], c: [], i: [] }, f: { p: [], c: [], i: [] } }; tiles.set(k, t); }
    return t;
  };
  const col = new THREE.Color();
  let nb = 0;
  for (let bi = 0; bi < ring.blds.length; bi++) {
    const b = ring.blds[bi], n = (b.length - 1) >> 1; if (n < 3) continue;
    let ar = 0, cx = 0, cz = 0;
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, x0 = b[1 + k * 2], z0 = b[2 + k * 2], x1 = b[1 + k2 * 2], z1 = b[2 + k2 * 2]; ar += x0 * z1 - x1 * z0; cx += x0; cz += z0; }
    cx /= n; cz /= n; const area = Math.abs(ar) / 2; if (area < 12) continue;
    const ccw = ar > 0;
    // 모양: 가장 긴 변 방향으로 길이 · 폭
    let sl = 0, sa = 0;
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, dx = b[1 + k2 * 2] - b[1 + k * 2], dz = b[2 + k2 * 2] - b[2 + k * 2], l = Math.hypot(dx, dz); if (l > sl) { sl = l; sa = Math.atan2(dx, dz); } }
    let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; const ux = Math.sin(sa), uz = Math.cos(sa);
    for (let k = 0; k < n; k++) { const px = b[1 + k * 2] - cx, pz = b[2 + k * 2] - cz, al = px * ux + pz * uz, la = px * -uz + pz * ux; u0 = Math.min(u0, al); u1 = Math.max(u1, al); w0 = Math.min(w0, la); w1 = Math.max(w1, la); }
    const bLen = u1 - u0, bWid = w1 - w0, fill = area / Math.max(1, bLen * bWid);
    const r1 = hr(bi, 3), r2 = hr(bi, 7);
    const slab = bWid > 9 && bWid < 23 && bLen > bWid * 2.1 && bLen < 140 && area > 260 && fill > 0.7;
    let h = b[0] || 6, pal = SMALL;
    if (h <= 8 && slab) { h = 30 + r1 * 36; pal = APT; }
    else if (h <= 8) { if (area > 2500) { h = 9 + r1 * 5; pal = FACT; } else if (area > 250) { h = Math.max(h, 7 + r1 * 7); pal = SHOP; } else h = Math.max(h, 4 + r1 * 4); }
    else pal = h >= 30 ? APT : SHOP;
    const wc = pal[Math.floor(r2 * pal.length) % pal.length];
    const y0 = groundY(cx, cz) - 0.2, y1 = y0 + 0.2 + h;
    const t = tileOf(cx, cz), Wg = t.w, Fg = t.f;
    // 벽: 변마다 사각형 (u = 둘레 / 3.6m 칸, v = 높이 / 3.1m 층)
    let per = 0;
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      const ax = b[1 + k * 2], az = b[2 + k * 2], bx = b[1 + k2 * 2], bz = b[2 + k2 * 2], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
      // 바깥쪽 법선
      let nx = (bz - az) / L, nz = -(bx - ax) / L; if (!ccw) { nx = -nx; nz = -nz; }
      const sh = 0.66 + 0.34 * Math.max(0, nx * LX + nz * LZ) / Math.hypot(LX, LZ);
      col.setHex(wc).multiplyScalar(sh);
      const base = Wg.p.length / 3;
      Wg.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
      const ua = per / 3.6, ub = (per + L) / 3.6, vt = (y1 - y0) / 3.1;
      Wg.u.push(ua, 0, ub, 0, ub, vt, ua, vt);
      for (let q = 0; q < 4; q++) Wg.c.push(col.r, col.g, col.b);
      if (ccw) Wg.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else Wg.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
      per += L;
    }
    // 지붕
    const contour = []; for (let k = 0; k < n; k++) contour.push(new THREE.Vector2(b[1 + k * 2], b[2 + k * 2]));
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { tris = []; }
    if (tris.length) {
      const base = Fg.p.length / 3; col.setHex(pal === SMALL && r1 < 0.35 ? 0x9b6a58 : 0x8e9399).multiplyScalar(0.92 + r2 * 0.12);
      for (let k = 0; k < n; k++) { Fg.p.push(b[1 + k * 2], y1, b[2 + k * 2]); Fg.c.push(col.r, col.g, col.b); }
      for (const tr of tris) { // 위에서 보이게 감기
        const [a, c, d] = tr, A = contour[a], C = contour[c], D = contour[d];
        const up = (C.x - A.x) * (D.y - A.y) - (C.y - A.y) * (D.x - A.x) < 0;
        if (up) Fg.i.push(base + a, base + c, base + d); else Fg.i.push(base + a, base + d, base + c);
      }
    }
    { const um = (u0 + u1) / 2, wm = (w0 + w1) / 2; if (addOBox) addOBox(cx + ux * um - uz * wm, cz + uz * um + ux * wm, Math.max(0.5, bWid / 2), Math.max(0.5, bLen / 2), sa, 'bld'); }
    nb++;
  }
  // 작은 길: 평평한 아스팔트 띠
  const roadC = new THREE.Color(0x5a5f66), lineC = new THREE.Color(0xd8d4c8);
  for (const [cls, pts] of ring.roads) {
    const hw = cls <= 4 ? 3.6 : cls === 5 ? 2.8 : 2.1;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      const px = -(bz - az) / L, pz = (bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const t = tileOf(mx, mz), F = t.f, ya = groundY(ax, az) + 0.3, yb = groundY(bx, bz) + 0.3;
      for (const [w, c, dy] of [[hw + 1.4, lineC, 0], [hw, roadC, 0.02]]) {
        const base = F.p.length / 3;
        F.p.push(ax + px * w, ya + dy, az + pz * w, bx + px * w, yb + dy, bz + pz * w, bx - px * w, yb + dy, bz - pz * w, ax - px * w, ya + dy, az - pz * w);
        for (let q = 0; q < 4; q++) F.c.push(c.r, c.g, c.b);
        F.i.push(base, base + 2, base + 1, base, base + 3, base + 2, base, base + 1, base + 2, base, base + 2, base + 3); // 양쪽 다 보이게
      }
    }
  }
  const wallMat = new THREE.MeshBasicMaterial({ map: winTex(), vertexColors: true, side: THREE.DoubleSide });
  const flatMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const grp = new THREE.Group(); grp.name = 'farRing';
  const mk = (G, mat, uv) => {
    if (!G.i.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(G.p), 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(G.u), 2));
    const c8 = new Uint8Array(G.c.length); for (let i = 0; i < G.c.length; i++) c8[i] = Math.max(0, Math.min(255, Math.round(G.c[i] * 255)));
    g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    const nv = G.p.length / 3; g.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(G.i), 1) : new THREE.BufferAttribute(new Uint16Array(G.i), 1));
    g.computeBoundingSphere();
    // GPU로 올린 뒤에는 자바스크립트 쪽 배열을 버려 태블릿 메모리 아끼기
    const free = function () { this.array = new this.array.constructor(0); }; for (const at of Object.values(g.attributes)) at.onUpload(free); g.index.onUpload(free);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; grp.add(m);
  };
  for (const t of tiles.values()) { mk(t.w, wallMat, true); mk(t.f, flatMat, false); t.w = t.f = null; }
  scene.add(grp);
  if (W) { W.farMats = [wallMat, flatMat]; W.farRing = grp; }
  return { buildings: nb, tiles: tiles.size };
}
