// 땅 높낮이 (실제 고도)
// 게임 속 세상은 계산하기 쉽게 평평해요 (길은 높이 0). 화면에 그릴 때만 실제 땅 높이만큼 올려 그려요.
//  - 안 움직이는 것(길 · 땅 · 건물): 만들 때 높이를 미리 더해 둬요 (bake) → 정확하고 빠름
//  - 움직이는 것(차 · 사람 · 신호등 …): 그래픽 카드가 꼭짓점마다 높이를 더해요
//  - 카메라가 선 곳의 높이를 빼서, 카메라는 늘 계산상의 자리(평지)에 그대로 있어요
import * as THREE from 'three';

const U = { tex: { value: null }, org: { value: new THREE.Vector4(0, 0, 1, 0) }, ref: { value: 0 } };
export const WARP = {
  on: false, amt: 1, U,
  x0: 0, z0: 0, cs: 64, cnx: 0, cnz: 0, C: null, qx0: 0, qz0: 0, // 조절점 (64m) → 3차 B-스플라인 면
  qs: 20, qnx: 0, qnz: 0, Q: null, // 빠른 조회용 20m 격자 (그래픽 카드와 똑같은 값)
  g0: 0, mainCam: null, tilt: true, skip: '', stat: { split: 0, tris: 0 },
};

// ---------- 높이 구하기 ----------
// 정확한 높이 (매끄러운 면): 길 · 차선처럼 납작한 것끼리 딱 맞아야 할 때
export function warpH(x, z) {
  // 조회 격자(태블릿: 불러온 동네) 밖은 그래픽 카드가 그리는 값과 똑같이 (가장자리 값이 이어지다 2km에 걸쳐 0으로)
  if (WARP.Q && (x < WARP.qx0 || z < WARP.qz0 || x > WARP.qx1 || z > WARP.qz1)) return warpHq(x, z);
  return warpTrue(x, z);
}
// 실제 면 그대로 (먼 산 능선 계산용)
export function warpTrue(x, z) {
  const C = WARP.C; if (!C) return 0;
  const fx = (x - WARP.x0) / WARP.cs, fz = (z - WARP.z0) / WARP.cs;
  const i = Math.floor(fx), j = Math.floor(fz), nx = WARP.cnx, nz = WARP.cnz;
  if (i < -2 || j < -2 || i > nx + 1 || j > nz + 1) return 0;
  const t = fx - i, s = fz - j;
  const t2 = t * t, t3 = t2 * t, s2 = s * s, s3 = s2 * s;
  const wx0 = (1 - 3 * t + 3 * t2 - t3) / 6, wx1 = (3 * t3 - 6 * t2 + 4) / 6, wx2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, wx3 = t3 / 6;
  const wz0 = (1 - 3 * s + 3 * s2 - s3) / 6, wz1 = (3 * s3 - 6 * s2 + 4) / 6, wz2 = (-3 * s3 + 3 * s2 + 3 * s + 1) / 6, wz3 = s3 / 6;
  const i0 = i - 1 < 0 ? 0 : i - 1 > nx - 1 ? nx - 1 : i - 1, i1 = i < 0 ? 0 : i > nx - 1 ? nx - 1 : i, i2 = i + 1 < 0 ? 0 : i + 1 > nx - 1 ? nx - 1 : i + 1, i3 = i + 2 < 0 ? 0 : i + 2 > nx - 1 ? nx - 1 : i + 2;
  let v = 0;
  for (let q = 0; q < 4; q++) {
    const jj = j - 1 + q, r = (jj < 0 ? 0 : jj > nz - 1 ? nz - 1 : jj) * nx;
    v += (C[r + i0] * wx0 + C[r + i1] * wx1 + C[r + i2] * wx2 + C[r + i3] * wx3) * (q === 0 ? wz0 : q === 1 ? wz1 : q === 2 ? wz2 : wz3);
  }
  return v;
}
// 빠른 높이 (20m 격자 사이를 곧게): 건물 · 나무 · 차처럼 1~2cm 차이는 안 보이는 것
export function warpHq(x, z) {
  const Q = WARP.Q; if (!Q) return 0;
  let fx = (x - WARP.qx0) / WARP.qs, fz = (z - WARP.qz0) / WARP.qs;
  const mx = WARP.qnx - 1.001, mz = WARP.qnz - 1.001;
  const f0x = fx, f0z = fz;
  fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mz ? mz : fz;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * WARP.qnx + i;
  const h = (Q[k] * (1 - u) + Q[k + 1] * u) * (1 - v) + (Q[k + WARP.qnx] * (1 - u) + Q[k + WARP.qnx + 1] * u) * v;
  const o = Math.max(-f0x, f0x - mx, -f0z, f0z - mz, 0); // 격자 밖으로 나간 칸 수 → 100칸(2km)에 걸쳐 0으로
  if (o <= 0) return h;
  const t = Math.min(1, o / 100); return h * (1 - t * t * (3 - 2 * t));
}
// 기울기 (x쪽, z쪽으로 1m 갈 때 몇 m 올라가는지)
export function warpGrad(x, z, d = 4) {
  if (!WARP.on) return [0, 0];
  return [(warpH(x + d, z) - warpH(x - d, z)) / (2 * d), (warpH(x, z + d) - warpH(x, z - d)) / (2 * d)];
}
// 해발 높이 (m) — 화면에 보여 줄 때
export const altitudeAt = (x, z) => (WARP.on && x > WARP.x0 + 300 && z > WARP.z0 + 300 && x < WARP.x0 + (WARP.cnx - 1) * WARP.cs - 300 && z < WARP.z0 + (WARP.cnz - 1) * WARP.cs - 300 ? WARP.g0 + warpH(x, z) : null); // 광주 밖(다른 도시)은 자료가 없어요

// ---------- 자료 풀기 ----------
function b64(s) { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
// d: gjdem.js 의 내용. 돌려주는 것: 산 높이(D) 격자
export function setWarpData(d) {
  if (!d) { WARP.on = false; WARP.C = WARP.Q = null; if (U.tex.value) { U.tex.value.dispose(); U.tex.value = null; } return null; }
  const { cnx, cnz } = d, raw = b64(d.g), dv = new DataView(raw.buffer), C = new Float32Array(cnx * cnz);
  let p = 0;
  for (let j = 0; j < cnz; j++) {
    let a = dv.getInt16(p, true), b = a + dv.getInt16(p + 2, true); p += 4;
    C[j * cnx] = a * d.cu; C[j * cnx + 1] = b * d.cu;
    for (let i = 2; i < cnx; i++) { const c = 2 * b - a + dv.getInt8(p++); C[j * cnx + i] = c * d.cu; a = b; b = c; }
  }
  Object.assign(WARP, { x0: d.x0, z0: d.z0, cs: d.cs, cnx, cnz, C, g0: d.g0, Q: null });
  WARP.on = true;
  warpRegion(d.x0, d.z0, d.x0 + (cnx - 1) * d.cs, d.z0 + (cnz - 1) * d.cs);
  // 산 (D): 줄마다 처음 값 + 차분, 0이 이어지면 (128, 길이)
  const rd = b64(d.d), dn = d.dnx * d.dnz, D = new Float32Array(dn);
  for (let j = 0, q = 0; j < d.dnz; j++) {
    let prev = rd[q] | (rd[q + 1] << 8); q += 2; D[j * d.dnx] = prev * d.du;
    for (let i = 1; i < d.dnx;) {
      const b = rd[q++];
      if (b === 128) { i += rd[q++]; continue; }
      prev += b > 127 ? b - 256 : b; D[j * d.dnx + i++] = prev * d.du;
    }
  }
  WARP.D = { x0: d.x0, z0: d.z0, step: d.ds, nx: d.dnx, nz: d.dnz, h: D };
  return WARP.D;
}
// 20m 격자 (그래픽 카드용 · 빠른 조회용): 매끄러운 면을 촘촘히 찍어 둠. 태블릿은 불러온 동네만 (메모리 아끼기) — 밖은 가장자리 값이 이어져요
export function warpRegion(x0, z0, x1, z1) {
  const C = WARP.C; if (!C) return;
  const qs = WARP.qs, cs = WARP.cs, cnx = WARP.cnx, cnz = WARP.cnz;
  const X0 = WARP.x0, Z0 = WARP.z0, X1 = X0 + (cnx - 1) * cs, Z1 = Z0 + (cnz - 1) * cs;
  x0 = Math.max(X0, Math.floor(x0 / qs) * qs); z0 = Math.max(Z0, Math.floor(z0 / qs) * qs); x1 = Math.min(X1, x1); z1 = Math.min(Z1, z1);
  const qnx = Math.max(2, Math.floor((x1 - x0) / qs) + 1), qnz = Math.max(2, Math.floor((z1 - z0) / qs) + 1), Q = new Float32Array(qnx * qnz);
  const WX = new Float32Array(qnx * 4), IX = new Int32Array(qnx * 4), cl = (v, n) => (v < 0 ? 0 : v > n - 1 ? n - 1 : v);
  const wts = (t) => { const t2 = t * t, t3 = t2 * t; return [(1 - 3 * t + 3 * t2 - t3) / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6]; };
  for (let i = 0; i < qnx; i++) { const f = (x0 + i * qs - X0) / cs, i0 = Math.floor(f), w = wts(f - i0); for (let q = 0; q < 4; q++) { WX[i * 4 + q] = w[q]; IX[i * 4 + q] = cl(i0 - 1 + q, cnx); } }
  const tmp = new Float32Array(cnz * qnx);
  for (let j = 0; j < cnz; j++) for (let i = 0; i < qnx; i++) { const r = j * cnx, k = i * 4; tmp[j * qnx + i] = C[r + IX[k]] * WX[k] + C[r + IX[k + 1]] * WX[k + 1] + C[r + IX[k + 2]] * WX[k + 2] + C[r + IX[k + 3]] * WX[k + 3]; }
  for (let j = 0; j < qnz; j++) {
    const f = (z0 + j * qs - Z0) / cs, j0 = Math.floor(f), w = wts(f - j0), r0 = cl(j0 - 1, cnz) * qnx, r1 = cl(j0, cnz) * qnx, r2 = cl(j0 + 1, cnz) * qnx, r3 = cl(j0 + 2, cnz) * qnx;
    for (let i = 0; i < qnx; i++) Q[j * qnx + i] = tmp[r0 + i] * w[0] + tmp[r1 + i] * w[1] + tmp[r2 + i] * w[2] + tmp[r3 + i] * w[3];
  }
  Object.assign(WARP, { qx0: x0, qz0: z0, qx1: x0 + (qnx - 1.001) * qs, qz1: z0 + (qnz - 1.001) * qs, qnx, qnz, Q });
  if (U.tex.value) U.tex.value.dispose();
  const tex = new THREE.DataTexture(Q, qnx, qnz, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.needsUpdate = true;
  U.tex.value = tex; U.org.value.set(x0, z0, 1 / qs, U.org.value.w);
}
// 산 높이 (길이 타는 면보다 솟은 만큼, m)
export function hillH(x, z) {
  const D = WARP.D; if (!D) return 0;
  const fx = (x - D.x0) / D.step, fz = (z - D.z0) / D.step, i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= D.nx - 1 || j >= D.nz - 1) return 0;
  const u = fx - i, v = fz - j, k = j * D.nx + i, h = D.h;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + D.nx] * (1 - u) + h[k + D.nx + 1] * u) * v;
}

// ---------- 그리기 (셰이더) ----------
const PARS = `#define WARP_ON
uniform highp sampler2D uWarpTex;
uniform vec4 uWarpOrg;
uniform float uWarpRef;
attribute float aBake;
float warpAt( vec2 xz ) {
	vec2 f0 = ( xz - uWarpOrg.xy ) * uWarpOrg.z, fm = max( vec2( textureSize( uWarpTex, 0 ) ) - 1.001, vec2( 0.0 ) );
	vec2 f = clamp( f0, vec2( 0.0 ), fm );
	vec2 fo = max( max( - f0, f0 - fm ), vec2( 0.0 ) );
	float fade = 1.0 - smoothstep( 0.0, 100.0, max( fo.x, fo.y ) );
	ivec2 i = ivec2( floor( f ) ); vec2 t = f - vec2( i );
	float a = texelFetch( uWarpTex, i, 0 ).r, b = texelFetch( uWarpTex, i + ivec2( 1, 0 ), 0 ).r;
	float c = texelFetch( uWarpTex, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uWarpTex, i + ivec2( 1, 1 ), 0 ).r;
	return mix( mix( a, b, t.x ), mix( c, d, t.x ), t.y ) * fade;
}
`;
THREE.ShaderChunk.project_vertex += `
#ifdef WARP_ON
	float warpDy = 0.0;
	if ( uWarpOrg.w > 0.0 ) {
		warpDy = - uWarpRef;
		if ( aBake < 0.5 ) {
			vec4 warpP = vec4( transformed, 1.0 );
			#ifdef USE_INSTANCING
				warpP = instanceMatrix * warpP;
			#endif
			warpP = modelMatrix * warpP;
			warpDy += warpAt( warpP.xz );
		}
		warpDy *= uWarpOrg.w;
		mvPosition.xyz += viewMatrix[ 1 ].xyz * warpDy;
		gl_Position = projectionMatrix * mvPosition;
	}
#endif`;
{ // 그림자 · 반사 계산에 쓰는 세계 좌표도 같이 올림
  const s = THREE.ShaderChunk.worldpos_vertex, k = s.lastIndexOf('#endif');
  THREE.ShaderChunk.worldpos_vertex = s.slice(0, k) + '\t#ifdef WARP_ON\n\t\tworldPosition.y += warpDy;\n\t#endif\n' + s.slice(k);
}
{ // 스프라이트 (항상 카메라를 보는 판): 중심점 기준으로 올림
  const key = 'vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );', v = THREE.ShaderLib.sprite.vertexShader;
  if (v.includes(key)) THREE.ShaderLib.sprite.vertexShader = v.replace(key, key + '\n\t#ifdef WARP_ON\n\tif ( uWarpOrg.w > 0.0 ) mvPosition.xyz += viewMatrix[ 1 ].xyz * ( ( warpAt( modelMatrix[ 3 ].xz ) - uWarpRef ) * uWarpOrg.w );\n\t#endif');
}
// 모든 재질에 끼워 넣기 (자기 onBeforeCompile 이 있는 재질은 거기서 warpHook 을 불러 줘야 해요)
export function warpHook(shader, renderer, mat) {
  if (renderer && (renderer.__noWarp || (renderer.capabilities && !renderer.capabilities.isWebGL2))) return;
  if (mat && (mat.isShaderMaterial || (mat.userData && mat.userData.noWarp))) return;
  const vs = shader.vertexShader;
  if (!vs || vs.includes('WARP_ON') || !(vs.includes('#include <project_vertex>') || (mat && mat.isSpriteMaterial))) return;
  shader.uniforms.uWarpTex = U.tex; shader.uniforms.uWarpOrg = U.org; shader.uniforms.uWarpRef = U.ref;
  shader.vertexShader = PARS + vs;
}
// 직접 만든 셰이더 재질도 차와 같이 땅 높이를 따라가게 (project_vertex 를 쓰는 것만)
export function warpShader(mat) {
  mat.onBeforeCompile = (shader) => { if (shader.vertexShader.includes('WARP_ON')) return; shader.uniforms.uWarpTex = U.tex; shader.uniforms.uWarpOrg = U.org; shader.uniforms.uWarpRef = U.ref; shader.vertexShader = PARS + shader.vertexShader; };
  mat.customProgramCacheKey = () => 'wshader'; return mat;
}
THREE.Material.prototype.onBeforeCompile = function (shader, renderer) { warpHook(shader, renderer, this); };
THREE.Material.prototype.customProgramCacheKey = function () { return (this.userData && this.userData.noWarp ? 'nw|' : 'w|') + this.onBeforeCompile.toString(); };

// 그릴 때마다: 카메라가 선 곳의 높이를 기준으로 삼고, 비탈에선 카메라도 같이 기울여요
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _up0 = new THREE.Vector3(), _t = new THREE.Vector3();
export function installWarp(renderer) {
  if (renderer.__warp) return; renderer.__warp = true;
  const orig = renderer.render;
  renderer.render = function (scene, camera) {
    const on = WARP.on && WARP.amt > 0 && !(scene.userData && scene.userData.noWarp) && renderer.capabilities.isWebGL2;
    U.org.value.w = on ? WARP.amt : 0;
    if (!on) return orig.call(this, scene, camera);
    camera.updateWorldMatrix(true, false);
    _p.setFromMatrixPosition(camera.matrixWorld);
    U.ref.value = warpH(_p.x, _p.z);
    let tilted = false;
    if (WARP.tilt && camera === WARP.mainCam && !camera.isOrthographicCamera) {
      const [gx, gz] = warpGrad(_p.x, _p.z, 5);
      if (Math.abs(gx) + Math.abs(gz) > 0.002) {
        const e = camera.matrixWorld.elements;
        _f.set(-e[8], -e[9], -e[10]); _u.set(e[4], e[5], e[6]);
        _f.y += (gx * _f.x + gz * _f.z) * WARP.amt; if (WARP.roll) _u.y += (gx * _u.x + gz * _u.z) * WARP.amt; // 앞뒤로만 기울여요 (옆으로도 기울이면 건물이 쓰러져 보여요)
        _q.copy(camera.quaternion); _up0.copy(camera.up);
        camera.up.copy(_u).normalize(); camera.lookAt(_t.copy(_p).add(_f)); camera.updateWorldMatrix(false, false);
        tilted = true;
      }
    }
    try { return orig.call(this, scene, camera); } finally { if (tilted) { camera.quaternion.copy(_q); camera.up.copy(_up0); camera.updateWorldMatrix(false, false); } }
  };
}

// ---------- 미리 올려 두기 (bake) ----------
// (도형마다 따로 만들어요 — 같이 쓰면 한 도형을 지울 때 다른 도형의 표시까지 사라져서, 높이가 두 번 더해졌어요)
function bakeAttr(n) { return new THREE.BufferAttribute(new Uint8Array(n).fill(255), 1, true); }
// 이미 높이를 더한 도형이라고 표시 (그래픽 카드가 또 더하지 않게)
export function markBaked(geo) { geo.setAttribute('aBake', bakeAttr(geo.attributes.position.count)); return geo; }
// 꼭짓점마다 높이 더하기 (pos: 지역 좌표, 원점 ox · oz). 판정 상자는 평지 기준 그대로 둬요 (보이는지 판정은 평지 세상에서 해요)
export function bakeGeo(geo, ox = 0, oz = 0, fast = false) {
  if (!WARP.on) return geo;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingBox) geo.computeBoundingBox();
  const p = geo.attributes.position.array, H = fast ? warpHq : warpH;
  for (let i = 0; i < p.length; i += 3) p[i + 1] += H(p[i] + ox, p[i + 2] + oz);
  geo.attributes.position.needsUpdate = true;
  return markBaked(geo);
}
// 삼각형 더미를 땅 굴곡에 맞게 잘게 나누고 높이를 더해요.
//  - 평평한 큰 판(길 · 인도 · 물)은 꼭짓점 사이가 곧은 선이라, 굽은 땅에선 가운데가 뜨거나 묻혀요 → 굽은 곳만 쪼갬
//  - pos: [x,y,z,…] (지역 좌표), extra: [{ a: 배열, n: 꼭짓점당 개수 }] 같이 나눌 값(색 · 법선 · uv)
//  돌려주는 것: { pos(높이는 아직 안 더함), gy(꼭짓점마다 더할 높이), extra: [배열…] } — 판정 상자를 평지 기준으로 먼저 잰 뒤 gy 를 더해요
export function subdivBake(pos, extra, ox, oz, tol = 0.004, minLen = 4, tag = 'x') {
  const nT = pos.length / 9, ne = extra.length;
  const out = [], og = [], oe = extra.map(() => []);
  const st = []; // 스택: 삼각형 하나 = 꼭짓점 3개 × (x,y,z,g, extra…)
  const W = 4 + extra.reduce((s, e) => s + e.n, 0);
  const tri = new Float64Array(W * 3), min2 = minLen * minLen;
  let split = 0;
  for (let t = 0; t < nT; t++) {
    const k0 = t * 9;
    const g0 = warpH(pos[k0] + ox, pos[k0 + 2] + oz), g1 = warpH(pos[k0 + 3] + ox, pos[k0 + 5] + oz), g2 = warpH(pos[k0 + 6] + ox, pos[k0 + 8] + oz);
    { // 빠른 길: 나눌 필요 없는 삼각형 (대부분)은 그대로
      let need = false;
      for (let a = 0; a < 3 && !need; a++) {
        const b = (a + 1) % 3, ka = k0 + a * 3, kb = k0 + b * 3, dx = pos[kb] - pos[ka], dz = pos[kb + 2] - pos[ka + 2];
        if (dx * dx + dz * dz < min2) continue;
        const ga = a === 0 ? g0 : a === 1 ? g1 : g2, gb = b === 0 ? g0 : b === 1 ? g1 : g2;
        if (Math.abs(warpH((pos[ka] + pos[kb]) / 2 + ox, (pos[ka + 2] + pos[kb + 2]) / 2 + oz) - (ga + gb) / 2) > tol) need = true;
      }
      if (!need) {
        out.push(pos[k0], pos[k0 + 1], pos[k0 + 2], pos[k0 + 3], pos[k0 + 4], pos[k0 + 5], pos[k0 + 6], pos[k0 + 7], pos[k0 + 8]); og.push(g0, g1, g2);
        for (let e = 0; e < ne; e++) { const ex = extra[e], n3 = ex.n * 3, b = t * n3, dst = oe[e]; for (let q = 0; q < n3; q++) dst.push(ex.a[b + q]); }
        continue;
      }
    }
    for (let v = 0; v < 3; v++) {
      const o = v * W, k = t * 9 + v * 3; tri[o] = pos[k]; tri[o + 1] = pos[k + 1]; tri[o + 2] = pos[k + 2]; tri[o + 3] = v === 0 ? g0 : v === 1 ? g1 : g2;
      let w = 4; for (let e = 0; e < ne; e++) { const ex = extra[e], n = ex.n, b = (t * 3 + v) * n; for (let q = 0; q < n; q++) tri[o + w++] = ex.a[b + q]; }
    }
    st.length = 0; st.push(Array.from(tri));
    let guard = 0;
    while (st.length) {
      const T = st.pop();
      // 어긋나는 변이 하나라도 있으면 나눔: 길쭉한 삼각형(띠)은 길이 방향으로 토막, 통통한 삼각형은 가장 긴 변을 반으로
      let best = -1, bl = 0, bm = 0, bad = false, sh = -1, sl = Infinity, emax = 0;
      if (guard < 3000) for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3, A = a * W, B = b * W, dx = T[B] - T[A], dz = T[B + 2] - T[A + 2], l2 = dx * dx + dz * dz;
        if (l2 < sl) { sl = l2; sh = a; }
        if (l2 < min2) continue;
        const gm = warpH((T[A] + T[B]) / 2 + ox, (T[A + 2] + T[B + 2]) / 2 + oz), er = Math.abs(gm - (T[A + 3] + T[B + 3]) / 2);
        if (er > tol) bad = true;
        if (er > emax) emax = er;
        if (l2 > bl) { bl = l2; best = a; bm = gm; }
      }
      if (!bad) best = -1;
      if (best >= 0 && bl > sl * 9) { // 띠: 짧은 변(sh → sh+1)의 맞은편 꼭짓점에서부터 k 토막
        const ap = (sh + 2) % 3 * W, pb = sh * W, pc = (sh + 1) % 3 * W, k = Math.min(48, Math.max(2, Math.ceil(Math.sqrt(emax / tol) * 1.15)));
        const mk = (o1, o2, t) => { const v = new Array(W); for (let q = 0; q < W; q++) v[q] = T[o1 + q] + (T[o2 + q] - T[o1 + q]) * t; v[3] = warpH(v[0] + ox, v[2] + oz); return v; };
        const vA = T.slice(ap, ap + W); let pP = vA, pQ = vA;
        for (let i = 1; i <= k; i++) {
          const P = i === k ? T.slice(pb, pb + W) : mk(ap, pb, i / k), Qv = i === k ? T.slice(pc, pc + W) : mk(ap, pc, i / k);
          if (i === 1) st.push(vA.concat(P, Qv)); else st.push(pP.concat(P, Qv), pP.concat(Qv, pQ));
          pP = P; pQ = Qv;
        }
        guard += k; split += 2 * k - 2;
        continue;
      }
      if (best < 0) {
        for (let v = 0; v < 3; v++) { const o = v * W; out.push(T[o], T[o + 1], T[o + 2]); og.push(T[o + 3]); let w = 4; for (let e = 0; e < ne; e++) { const n = extra[e].n, dst = oe[e]; for (let q = 0; q < n; q++) dst.push(T[o + w++]); } }
        continue;
      }
      guard++; split++;
      const a = best, b = (a + 1) % 3, c = (a + 2) % 3, A = a * W, B = b * W, Cc = c * W;
      const M = new Array(W); for (let q = 0; q < W; q++) M[q] = (T[A + q] + T[B + q]) / 2; M[3] = bm;
      const T1 = new Array(W * 3), T2 = new Array(W * 3);
      for (let q = 0; q < W; q++) { T1[q] = T[A + q]; T1[W + q] = M[q]; T1[2 * W + q] = T[Cc + q]; T2[q] = M[q]; T2[W + q] = T[B + q]; T2[2 * W + q] = T[Cc + q]; }
      st.push(T1, T2);
    }
  }
  WARP.stat.split += split; WARP.stat.tris += nT; { const S = WARP.stat[tag] || (WARP.stat[tag] = [0, 0]); S[0] += nT; S[1] += split; }
  return { pos: new Float32Array(out), gy: new Float32Array(og), extra: oe.map((a) => new Float32Array(a)) };
}
