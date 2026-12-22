// 🔍 또렷한 계기판 · 태블릿
// 바깥 풍경은 가벼운 해상도(PERF.pr)로 따로 그려 화면에 펼치고, 계기판 · 태블릿 자리만 기기의 진짜 화소로 한 번 더 그려요.
//  → 태블릿이 느려지지 않으면서 글씨 · 눈금이 뭉개지지 않아요. 운전대 · 계기판 갓에 가려지는 것도 그대로예요.
import * as THREE from 'three';
import { warpHook } from './warp.js';

const _p = new THREE.Vector3(), _q = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
export class SharpView {
  // o: { samples: 부드럽게 겹쳐 찍는 수, npr: 화면의 진짜 화소 비율, crisp: 살짝 선명하게 }
  constructor(renderer, o) {
    this.r = renderer; this.npr = o.npr; this.crisp = !!o.crisp;
    const rt = this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: o.samples, depthBuffer: true, stencilBuffer: true, generateMipmaps: false });
    // 화면에 바로 그릴 때와 색 · 셰이더가 똑같게 (톤매핑 · sRGB 까지 끝낸 색을 8비트로 담아요)
    rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8';
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: rt.texture }, px: { value: new THREE.Vector2() }, amt: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tex; uniform vec2 px; uniform float amt; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tex, vUv).rgb;
          if (amt > 0.0) { // 늘려서 부드러워진 테두리를 조금만 또렷하게 (번쩍이는 테두리가 안 생기게 이웃 색 범위 안에서만)
            vec3 a = texture2D(tex, vUv + vec2(px.x, 0.0)).rgb, b = texture2D(tex, vUv - vec2(px.x, 0.0)).rgb, d = texture2D(tex, vUv + vec2(0.0, px.y)).rgb, e = texture2D(tex, vUv - vec2(0.0, px.y)).rgb;
            vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
            c = clamp(c + (c - (a + b + d + e) * 0.25) * amt, lo, hi);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad); this.scene.userData.noWarp = true; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.rects = []; this.for = null; this.see = [];
  }
  size(pr) {
    const w = Math.max(2, Math.floor(innerWidth * pr)), h = Math.max(2, Math.floor(innerHeight * pr));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    this.rt.viewport.set(0, 0, w, h); this.rt.scissor.set(0, 0, w, h); this.rt.scissorTest = false;
    this.pr = pr;
  }
  // 풍경을 가벼운 해상도로 그리고 화면에 펼치기. fn: 그리는 일 (없으면 scene · camera 그대로)
  world(scene, camera, pr, fn) {
    const r = this.r; this.size(pr);
    r.setRenderTarget(this.rt); if (fn) fn(this.rt); else r.render(scene, camera); r.setRenderTarget(null);
    this.mat.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.mat.uniforms.amt.value = this.crisp && this.npr / pr > 1.2 ? 0.55 : 0;
    r.render(this.scene, this.cam);
  }
  // 화면 판(mesh)이 화면에서 차지하는 네모 (CSS px, 8의 배수) — 너무 작거나 뒤에 있으면 null
  rect(mesh, camera, pad) {
    mesh.updateWorldMatrix(true, false);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of _q) {
      _p.set(x * (1 + pad), y * (1 + pad * 1.5), 0).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse); if (_p.z > -0.05) return null;
      _p.applyMatrix4(camera.projectionMatrix); const sx = (_p.x + 1) / 2 * innerWidth, sy = (1 - _p.y) / 2 * innerHeight;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    if (x1 - x0 < 60) return null;
    x0 = Math.max(0, Math.floor(x0 / 8) * 8); y0 = Math.max(0, Math.floor(y0 / 8) * 8); x1 = Math.min(innerWidth, Math.ceil(x1 / 8) * 8); y1 = Math.min(innerHeight, Math.ceil(y1 / 8) * 8);
    return x1 - x0 < 16 || y1 - y0 < 16 ? null : [x0, y0, x1 - x0, y1 - y0];
  }
  // 차(group)를 계기판 · 태블릿 자리에만 진짜 화소로 다시 그리기
  screens(scene, camera, group, meshes) {
    this.rects.length = 0; if (this.npr / this.pr < 1.2) return;
    for (const m of meshes) { if (!m || !m.visible) continue; const q = this.rect(m, camera, 0.16); if (q) this.rects.push(q); }
    if (!this.rects.length) return;
    const r = this.r;
    if (this.for !== group) { this.for = group; this.see = []; group.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && m.transparent && !m.isShaderMaterial) this.see.push(o); }); } // 유리처럼 비치는 것은 이미 풍경에 그려졌으니 빼요
    const vis = this.see.map((o) => o.visible); for (const o of this.see) o.visible = false;
    // 장면에는 이 차와 불빛만 (불빛 수가 같아야 셰이더를 새로 만들지 않아요)
    const kids = scene.children, list = [group], bg = scene.background, au = scene.matrixWorldAutoUpdate, ac = r.autoClear;
    const lights = (o) => { if (!o.visible) return; if (o.isLight) list.push(o); const c = o.children; for (let i = 0; i < c.length; i++) if (c[i].children.length || c[i].isLight) lights(c[i]); };
    for (const o of kids) if (o !== group) lights(o);
    scene.children = list; scene.background = null; scene.matrixWorldAutoUpdate = false; r.autoClear = false;
    try {
      r.setScissorTest(true);
      for (const [x, y, w, h] of this.rects) {
        const by = innerHeight - y - h; r.setViewport(x, by, w, h); r.setScissor(x, by, w, h); r.clearDepth();
        camera.setViewOffset(innerWidth, innerHeight, x, y, w, h); r.render(scene, camera);
      }
    } finally {
      camera.clearViewOffset(); camera.updateProjectionMatrix();
      r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); r.setScissor(0, 0, innerWidth, innerHeight);
      scene.children = kids; scene.background = bg; scene.matrixWorldAutoUpdate = au; r.autoClear = ac;
      this.see.forEach((o, i) => { o.visible = vis[i]; });
    }
  }
}
// 화면 그림을 읽을 때 한 단계 더 자세한 그림을 쓰게 (작게 보일 때 뿌옇게 섞이지 않게)
export function crispTex(mat) {
  mat.onBeforeCompile = (shader, renderer) => {
    warpHook(shader, renderer, mat);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, vMapUv, -0.9 );')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv, -0.9 ).rgb;');
  };
  mat.customProgramCacheKey = () => 'crisp'; return mat;
}
