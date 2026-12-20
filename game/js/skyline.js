// 먼 산 능선 (실제 고도): 안개 너머 멀리 있는 산은 그리지 않으니, 지평선에 실제 산 모양의 그림자만 둘러요
// → 시내 어디서든 무등산 · 어등산 쪽으로 진짜 산등성이가 보여요. 150m쯤 움직일 때마다 다시 계산 (1ms쯤)
import * as THREE from 'three';
import { WARP, warpH, warpTrue, hillH } from './warp.js';

const N = 160, R = 400;
export class Skyline {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 2 * 3), col = new Float32Array((N + 1) * 2 * 3), idx = [];
    for (let k = 0; k < N; k++) { const a = k * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    m.userData.noWarp = true; // 카메라에 붙어 다니는 배경이라 땅 높이를 더하지 않아요
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -9; this.mesh.visible = false;
    scene.add(this.mesh);
    this.px = 1e9; this.pz = 1e9; this.tan = new Float32Array(N + 1); this.dist = new Float32Array(N + 1);
  }
  update(cam, fog) {
    const on = WARP.on && fog && fog.far > 260; this.mesh.visible = on;
    if (!on) return;
    this.mesh.position.set(cam.x, cam.y, cam.z);
    this.mesh.material.color.copy(fog.color);
    if (Math.hypot(cam.x - this.px, cam.z - this.pz) < 150 && Math.abs(fog.far - (this.ff || 0)) < 80) return;
    this.px = cam.x; this.pz = cam.z; this.ff = fog.far;
    const eye = warpTrue(cam.x, cam.z) + cam.y, T = this.tan, Dm = this.dist, d0 = Math.max(500, fog.far * 0.7);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a); let best = -0.02, bd = 20000;
      for (let d = d0; d < 26000; d *= 1.07) {
        const x = cam.x + sx * d, z = cam.z + sz * d, t = (warpTrue(x, z) + hillH(x, z) - eye - d * d * 6.7e-8) / d; // 지구가 둥근 만큼 조금 낮춤
        if (t > best) { best = t; bd = d; }
      }
      T[k] = best; Dm[k] = bd;
    }
    T[N] = T[0]; Dm[N] = Dm[0];
    const pos = this.mesh.geometry.attributes.position, col = this.mesh.geometry.attributes.color, vis = Math.min(1, Math.max(0, (fog.far - 260) / 700));
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2, sx = Math.sin(a) * R, sz = Math.cos(a) * R, kk = k % N, t = (T[(kk + N - 1) % N] + T[kk] * 2 + T[(kk + 1) % N]) / 4;
      pos.setXYZ(k * 2, sx, -0.08 * R, sz); pos.setXYZ(k * 2 + 1, sx, t * R, sz);
      // 가까운 산은 짙게, 먼 산은 하늘빛에 가깝게 (안개 짙은 날은 거의 안 보이게)
      const h = Math.min(1, Math.max(0, (Dm[kk] - 800) / 15000)), w = (0.42 + 0.5 * h) * vis + (1 - vis);
      const r = 0.50 + (1 - 0.50) * w, gr = 0.62 + (1 - 0.62) * w, b = 0.60 + (1 - 0.60) * w;
      col.setXYZ(k * 2, r, gr, b); col.setXYZ(k * 2 + 1, r, gr, b);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
}
