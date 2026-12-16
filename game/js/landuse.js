// ===================== 광주 땅 쓰임새 (논밭 · 숲 · 과수원 · 묘지 · 공단 · 상가 …) =====================
// 오픈스트리트맵 땅 쓰임새 다각형(gjland.js)을 8m 칸 지도로 바꿔서
//  1) 땅 바닥 색을 동네마다 다르게 (논 · 밭 · 숲 · 잔디 · 공장 마당 · 학교 운동장 흙 …)
//  2) 내 주변에만 숲 나무 · 과수원 · 비닐하우스 · 묘지 봉분을 세워요 (멀리는 바닥 색만 → 태블릿도 가볍게)
import * as THREE from 'three';

// 칸 값 (셰이더와 같은 번호)
export const LU_ID = { farm: 1, orch: 2, wood: 3, grass: 4, scrub: 5, park: 6, golf: 7, cem: 8, pitch: 9, ind: 10, com: 11, res: 12, sch: 13, hosp: 14, wet: 15, sand: 16, rail: 17, mil: 18, play: 19 };
// 나중에 칠한 것이 위에 와요 (숲 위에 논, 동네 위에 공원 …)
const ORDER = ['wood', 'scrub', 'grass', 'farm', 'orch', 'golf', 'mil', 'res', 'ind', 'com', 'rail', 'sch', 'hosp', 'park', 'cem', 'pitch', 'play', 'wet', 'sand'];

const hr = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// 다각형(구멍 포함)을 칸 지도에 칠하기 — 짝수-홀수 규칙 주사선
function fillPoly(LU, rings, v) {
  const { x0, z0, res, nx, nz, a } = LU;
  let zmin = Infinity, zmax = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < zmin) zmin = r[i]; if (r[i] > zmax) zmax = r[i]; }
  const j0 = Math.max(0, Math.floor((zmin - z0) / res)), j1 = Math.min(nz - 1, Math.floor((zmax - z0) / res));
  const xs = [];
  for (let j = j0; j <= j1; j++) {
    const z = z0 + (j + 0.5) * res; xs.length = 0;
    for (const r of rings) {
      const n = r.length / 2;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n, az = r[i * 2 + 1], bz = r[k * 2 + 1];
        if ((az <= z) !== (bz <= z)) xs.push(r[i * 2] + (z - az) / (bz - az) * (r[k * 2] - r[i * 2]));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((p, q) => p - q);
    const row = j * nx;
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const i0 = Math.max(0, Math.ceil((xs[q] - x0) / res - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[q + 1] - x0) / res - 0.5));
      for (let i = i0; i <= i1; i++) a[row + i] = v;
    }
  }
}

// gjland 자료 → 칸 지도 (B: 지도 범위). 범위 밖 다각형은 건너뛰어요
export function buildLanduse(GL, B, res = 8) {
  const nx = Math.ceil((B.x1 - B.x0) / res), nz = Math.ceil((B.z1 - B.z0) / res);
  const LU = { x0: B.x0, z0: B.z0, res, nx, nz, a: new Uint8Array(nx * nz), farms: [], fcell: new Map() };
  const t0 = performance.now();
  const inB = (r) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1]; } return x1 >= B.x0 && x0 <= B.x1 && z1 >= B.z0 && z0 <= B.z1 ? [x0, x1, z0, z1] : null; };
  for (const k of ORDER) {
    const v = LU_ID[k];
    for (const pg of GL[k] || []) {
      const bb = inB(pg[0]); if (!bb) continue;
      fillPoly(LU, pg, v);
      if (k === 'farm') { // 비닐하우스 자리 고르기용: 넓은 논밭만, 가장 긴 변 방향
        const r = pg[0]; let area = 0, bl = 0, ang = 0;
        for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; area += r[i] * r[j + 1] - r[j] * r[i + 1]; const l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); if (l > bl) { bl = l; ang = Math.atan2(r[j] - r[i], r[j + 1] - r[i + 1]); } }
        area = Math.abs(area) / 2;
        const id = LU.farms.length;
        // 넓은 논밭의 약 1/3은 비닐하우스 단지 (나머지는 논 · 밭 그대로)
        if (area > 2500 && hr(Math.round(r[0]), Math.round(r[1])) < 0.34) {
          LU.farms.push({ rings: pg, bb, ang, ox: r[0], oz: r[1] });
          for (let cx = Math.floor(bb[0] / 300); cx <= Math.floor(bb[1] / 300); cx++) for (let cz = Math.floor(bb[2] / 300); cz <= Math.floor(bb[3] / 300); cz++) { const key = cx * 100003 + cz; let L = LU.fcell.get(key); if (!L) LU.fcell.set(key, L = []); L.push(id); }
        }
      }
    }
  }
  LU.at = (x, z) => { const i = Math.floor((x - LU.x0) / res), j = Math.floor((z - LU.z0) / res); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : LU.a[j * nx + i]; };
  LU.ms = Math.round(performance.now() - t0);
  return LU;
}

// GPU용 칸 지도 (한 채널 8비트 · 가장 가까운 칸)
export function landuseTexture(LU) {
  const t = new THREE.DataTexture(LU.a, LU.nx, LU.nz, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
const EMPTY = (() => { const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat, THREE.UnsignedByteType); t.needsUpdate = true; return t; })();
export const LU_UNI = { luTex: { value: EMPTY }, luO: { value: new THREE.Vector2(0, 0) }, luS: { value: new THREE.Vector2(0, 0) } };
export function setLanduseUniforms(LU) {
  if (!LU) { LU_UNI.luTex.value = EMPTY; LU_UNI.luS.value.set(0, 0); return; }
  LU_UNI.luTex.value = landuseTexture(LU);
  LU_UNI.luO.value.set(LU.x0, LU.z0);
  LU_UNI.luS.value.set(1 / (LU.nx * LU.res), 1 / (LU.nz * LU.res));
}

// 셰이더 조각: gh/gn(잡음) 함수가 이미 있는 곳에 붙여요. 결과: luK(칸 번호), luCol(땅 색), luA(덮는 정도), luPave(포장 정도)
export const LU_GLSL_HEAD = `
  uniform sampler2D luTex; uniform vec2 luO; uniform vec2 luS;
  float luClass(vec2 p) {
    if (luS.x <= 0.0) return 0.0;
    vec2 j = vec2(gn(p * 0.13) - 0.5, gn(p * 0.13 + 17.0) - 0.5) * 9.0; // 칸 경계를 울퉁불퉁하게
    vec2 uv = (p + j - luO) * luS;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return floor(texture2D(luTex, uv).r * 255.0 + 0.5);
  }
  // 논 · 밭 조각: 줄마다 어긋난 직사각형 필지 + 흙 두렁
  vec3 luFarm(vec2 p, out float levee) {
    vec2 S = vec2(26.0, 58.0);
    float row = floor(p.y / S.y); p.x += gh(vec2(row, 3.7)) * S.x;
    vec2 c = floor(p / S), f = fract(p / S);
    vec2 e = min(f, 1.0 - f) * S; levee = 1.0 - smoothstep(0.6, 1.3, min(e.x, e.y));
    float r = gh(c + 0.37), fine = gn(p * 0.8);
    vec3 col;
    if (r < 0.5) col = mix(vec3(0.20, 0.38, 0.08), vec3(0.28, 0.46, 0.11), gn(p * 0.05 + c)) * (0.88 + 0.14 * sin(p.x * 2.6 + c.x)); // 벼 (줄지어 심은 모)
    else if (r < 0.64) col = vec3(0.58, 0.48, 0.18) * (0.9 + 0.12 * fine); // 익은 벼
    else if (r < 0.76) col = mix(vec3(0.24, 0.31, 0.32), vec3(0.34, 0.42, 0.44), fine); // 물 댄 논
    else if (r < 0.9) col = vec3(0.38, 0.28, 0.18) * (0.82 + 0.24 * step(0.5, fract(p.y * 0.8))); // 밭 고랑
    else col = vec3(0.30, 0.44, 0.14) * (0.8 + 0.3 * step(0.5, fract(p.x * 0.6))); // 채소밭 줄
    return mix(col, vec3(0.40, 0.38, 0.24), levee * 0.85);
  }
  vec3 luColor(float k, vec2 p, out float a, out float pave) {
    a = 0.0; pave = -1.0;
    float n1 = gn(p * 0.06), n2 = gn(p * 0.45);
    if (k < 0.5) { if (luS.x <= 0.0) return vec3(1.0); a = 0.6; return mix(mix(vec3(0.30, 0.42, 0.14), vec3(0.46, 0.46, 0.22), smoothstep(0.3, 0.75, n1)), vec3(0.20, 0.30, 0.10), smoothstep(0.62, 0.8, gn(p * 0.11 + 5.0)) * 0.8); } // 이름 없는 들판
    a = 1.0;
    if (k < 1.5) { float lv; return luFarm(p, lv); }                                  // 논밭
    if (k < 2.5) { vec2 f = fract(p / vec2(5.0, 4.5)) - 0.5; float t = smoothstep(0.42, 0.3, length(f)); return mix(vec3(0.34, 0.40, 0.18), vec3(0.14, 0.26, 0.08), t); } // 과수원 줄
    if (k < 3.5) return mix(vec3(0.07, 0.15, 0.05), vec3(0.14, 0.24, 0.07), n1) * (0.7 + 0.5 * gn(p * 0.35)) * (0.8 + 0.3 * gn(p * 1.9)); // 숲 (나무 지붕)
    if (k < 4.5) { a = 0.75; return mix(vec3(0.32, 0.44, 0.16), vec3(0.48, 0.48, 0.24), n1); } // 풀밭
    if (k < 5.5) return mix(vec3(0.18, 0.27, 0.10), vec3(0.34, 0.36, 0.18), n2) * (0.8 + 0.3 * n1); // 덤불
    if (k < 6.5) return mix(vec3(0.24, 0.44, 0.13), vec3(0.32, 0.50, 0.17), n1);       // 공원 잔디
    if (k < 7.5) return vec3(0.26, 0.50, 0.15) * (0.92 + 0.12 * step(0.5, fract(p.x / 9.0))); // 골프장 (깎은 줄무늬)
    if (k < 8.5) return mix(vec3(0.36, 0.46, 0.18), vec3(0.46, 0.50, 0.26), n2);      // 묘지 잔디
    if (k < 9.5) return mix(vec3(0.16, 0.44, 0.18), vec3(0.20, 0.50, 0.22), step(0.5, fract(p.x / 6.0))); // 운동장 잔디
    if (k < 10.5) { pave = 0.92; return vec3(1.0); }                                   // 공장 마당
    if (k < 11.5) { pave = 0.95; return vec3(1.0); }                                   // 상가
    if (k < 12.5) { pave = 0.72; return vec3(1.0); }                                   // 주택가
    if (k < 13.5) return mix(vec3(0.54, 0.42, 0.29), vec3(0.62, 0.50, 0.35), n2);     // 학교 운동장 흙
    if (k < 14.5) { pave = 0.85; return vec3(1.0); }                                   // 병원
    if (k < 15.5) return mix(vec3(0.18, 0.25, 0.12), vec3(0.26, 0.32, 0.28), n2);      // 습지
    if (k < 16.5) return mix(vec3(0.74, 0.68, 0.52), vec3(0.80, 0.74, 0.58), n2);      // 모래톱
    if (k < 17.5) return mix(vec3(0.38, 0.35, 0.32), vec3(0.46, 0.42, 0.37), n2);      // 철도 자갈
    if (k < 18.5) { a = 0.6; return vec3(0.32, 0.42, 0.18); }                          // 군부대 풀밭
    return vec3(0.62, 0.36, 0.26);                                                     // 놀이터 바닥
  }`;

// ---------- 내 주변 나무 · 하우스 · 봉분 ----------
function treeGeo(pine) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.22, pine ? 3.2 : 2.8, 5, 1, true).translate(0, pine ? 1.6 : 1.4, 0);
  parts.push([trunk, [0.36, 0.26, 0.19]]);
  if (pine) { parts.push([new THREE.ConeGeometry(2.1, 4.8, 7, 1, true).translate(0, 4.4, 0), [0.10, 0.21, 0.10]]); parts.push([new THREE.ConeGeometry(1.5, 3.6, 7, 1, true).translate(0, 6.6, 0), [0.12, 0.25, 0.11]]); }
  else { const c = new THREE.IcosahedronGeometry(2.1, 0); c.scale(1.05, 0.95, 1.05); c.translate(0, 4.1, 0); parts.push([c, [0.17, 0.30, 0.11]]); const c2 = new THREE.IcosahedronGeometry(1.4, 0); c2.translate(0.7, 5.3, -0.4); parts.push([c2, [0.21, 0.35, 0.13]]); }
  return mergeColored(parts);
}
function mergeColored(parts) {
  const pos = [], nrm = [], col = [];
  for (const [g0, c] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals();
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nrm.push(N[i], N[i + 1], N[i + 2]); const t = 0.85 + Math.max(0, Math.min(1, P[i + 1] / 7)) * 0.3; col.push(c[0] * t, c[1] * t, c[2] * t); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function houseGeo() { // 비닐하우스: 반원통 (길이 1 · 반지름 1) + 양 끝 막
  const g = new THREE.CylinderGeometry(1, 1, 1, 9, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2); // 둥근 쪽이 위로
  return g;
}

// 주변 장식 관리자: 칸(250m)마다 자리를 정해 두고, 가까운 칸들만 모아 한 번에 그려요 (그리기 4번)
export function makeScatter({ LU, scene, occ, groundY, waterAt, lite }) {
  const C = 250, R = lite ? 380 : 780, CAP = lite ? { blob: 2000, pine: 1200, gh: 500, mound: 700 } : { blob: 12000, pine: 7000, gh: 2200, mound: 2600 };
  const dens = lite ? 0.5 : 0.7; // 숲 8m 칸마다 나무가 설 확률
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const film = new THREE.MeshStandardMaterial({ color: 0xe6edf0, emissive: 0x4c5458, roughness: 0.35, metalness: 0.0, side: THREE.DoubleSide }); // 비닐: 햇빛이 비쳐 그늘 쪽도 희뿌옇게
  const turf = new THREE.MeshStandardMaterial({ color: 0x84a454, roughness: 1 });
  const mk = (geo, mat, cap) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const M = {
    blob: mk(treeGeo(false), leaf, CAP.blob), pine: mk(treeGeo(true), leaf, CAP.pine),
    gh: mk(houseGeo(), film, CAP.gh), mound: mk(new THREE.SphereGeometry(1, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2), turf, CAP.mound),
  };
  M.blob.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP.blob * 3), 3);
  M.pine.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP.pine * 3), 3);
  const cells = new Map(); // key → {blob:[], pine:[], gh:[], mound:[]} (x,y,z,ry,s… 묶음)
  const gen = (ci, cj) => {
    const out = { blob: [], pine: [], gh: [], mound: [] }, res = LU.res;
    const x0 = ci * C, z0 = cj * C;
    const i0 = Math.max(0, Math.floor((x0 - LU.x0) / res)), i1 = Math.min(LU.nx - 1, Math.floor((x0 + C - LU.x0) / res) - 1);
    const j0 = Math.max(0, Math.floor((z0 - LU.z0) / res)), j1 = Math.min(LU.nz - 1, Math.floor((z0 + C - LU.z0) / res) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = LU.a[j * LU.nx + i]; if (!k) continue;
      const r = hr(i, j), r2 = hr(j + 7, i + 3), r3 = hr(i * 3 + 1, j * 5 + 2);
      const x = LU.x0 + (i + 0.15 + r2 * 0.7) * res, z = LU.z0 + (j + 0.15 + r3 * 0.7) * res;
      let what = null, s = 1;
      if (k === 3) { if (r < dens) { const y = groundY(x, z); what = r2 < (y > 6 ? 0.6 : 0.3) ? 'pine' : 'blob'; s = 1.05 + r3 * 0.7; } }
      else if (k === 2) { if (r < (lite ? 0.55 : 0.85)) { what = 'blob'; s = 0.5 + r3 * 0.15; } }
      else if (k === 6) { if (r < 0.06) { what = 'blob'; s = 0.9 + r3 * 0.4; } }
      else if (k === 5) { if (r < 0.14) { what = 'blob'; s = 0.4 + r3 * 0.2; } }
      else if (k === 4 || k === 18) { if (r < 0.025) { what = r2 < 0.3 ? 'pine' : 'blob'; s = 0.8 + r3 * 0.4; } }
      else if (k === 8) { if (r < 0.6) what = 'mound'; }
      if (!what || occ(x, z) || waterAt(x, z)) continue;
      const y = groundY(x, z);
      if (what === 'mound') out.mound.push(x, y - 0.05, z, r2 * 6.28, 1.3 + r3 * 0.4);
      else out[what].push(x, y - 0.1, z, r2 * 6.28, s);
    }
    // 비닐하우스: 이 칸에 걸친 '하우스 단지' 논밭마다 필지 방향으로 줄지어
    const seen = new Set();
    for (let a = Math.floor(x0 / 300); a <= Math.floor((x0 + C) / 300); a++) for (let b = Math.floor(z0 / 300); b <= Math.floor((z0 + C) / 300); b++) {
      for (const id of LU.fcell.get(a * 100003 + b) || []) {
        if (seen.has(id)) continue; seen.add(id);
        const F = LU.farms[id], ux = Math.sin(F.ang), uz = Math.cos(F.ang), vx = uz, vz = -ux, L = 44, Wd = 7.5, GAPW = 9.5, GAPL = 49;
        // 이 칸 네 모서리를 필지 좌표(u: 길이 방향, v: 옆 방향)로
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const [px, pz] of [[x0, z0], [x0 + C, z0], [x0, z0 + C], [x0 + C, z0 + C]]) { const u = (px - F.ox) * ux + (pz - F.oz) * uz, v = (px - F.ox) * vx + (pz - F.oz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        for (let p = Math.floor(u0 / GAPL); p <= Math.ceil(u1 / GAPL); p++) for (let q = Math.floor(v0 / GAPW); q <= Math.ceil(v1 / GAPW); q++) {
          const u = (p + 0.5) * GAPL, v = (q + 0.5) * GAPW, cx = F.ox + ux * u + vx * v, cz = F.oz + uz * u + vz * v;
          if (cx < x0 || cx >= x0 + C || cz < z0 || cz >= z0 + C) continue;
          if (hr(p * 7 + id, q * 13) < 0.12) continue; // 군데군데 빈 필지
          let ok = true;
          for (const [du, dv] of [[-L / 2, -Wd / 2], [L / 2, -Wd / 2], [-L / 2, Wd / 2], [L / 2, Wd / 2], [0, 0], [-L / 4, 0], [L / 4, 0]]) { const px = cx + ux * du + vx * dv, pz = cz + uz * du + vz * dv; if (LU.at(px, pz) !== 1 || occ(px, pz) || waterAt(px, pz)) { ok = false; break; } }
          if (!ok) continue;
          out.gh.push(cx, groundY(cx, cz), cz, F.ang, L);
        }
      }
    }
    return out;
  };
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let lastKey = '', pending = [], busy = false;
  const rebuild = (px, pz) => {
    const act = [];
    for (const [key, c] of cells) { const d = Math.hypot(c.cx - px, c.cz - pz); if (d < R + C * 0.8) act.push([d, c.d]); }
    act.sort((a, b) => a[0] - b[0]);
    const n = { blob: 0, pine: 0, gh: 0, mound: 0 };
    for (const [, d] of act) for (const t of ['blob', 'pine', 'gh', 'mound']) {
      const A = d[t], mesh = M[t];
      for (let i = 0; i < A.length && n[t] < CAP[t]; i += 5) {
        const x = A[i], y = A[i + 1], z = A[i + 2], ry = A[i + 3], s = A[i + 4];
        qt.setFromAxisAngle(up, ry);
        if (t === 'gh') sv.set(3.75, 3.1, s); else if (t === 'mound') sv.set(s, s * 0.5, s); else sv.set(s, s * (0.9 + (s % 0.1) * 2), s);
        m4.compose(pv.set(x, y, z), qt, sv); mesh.setMatrixAt(n[t], m4);
        if (t === 'blob' || t === 'pine') { const h = (x * 0.37 + z * 0.11) % 1; col.setRGB(0.78 + Math.abs(h) * 0.42, 0.8 + Math.abs(h) * 0.34, 0.74 + Math.abs(h) * 0.3); mesh.setColorAt(n[t], col); }
        n[t]++;
      }
    }
    for (const t in M) { M[t].count = n[t]; M[t].instanceMatrix.needsUpdate = true; if (M[t].instanceColor) M[t].instanceColor.needsUpdate = true; }
    S.n = n;
  };
  const S = {
    M, n: null,
    update(px, pz, budgetMs = 3) {
      const ci = Math.floor(px / C), cj = Math.floor(pz / C), K = Math.ceil(R / C) + 1;
      const key = ci + ',' + cj;
      if (key !== lastKey) {
        lastKey = key; pending = [];
        for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) { const k = (ci + a) * 100003 + (cj + b); const cx = (ci + a + 0.5) * C, cz = (cj + b + 0.5) * C; if (Math.hypot(cx - px, cz - pz) < R + C && !cells.has(k)) pending.push([Math.hypot(cx - px, cz - pz), ci + a, cj + b, k]); }
        pending.sort((p, q) => p[0] - q[0]);
        for (const [k, c] of cells) if (Math.hypot(c.cx - px, c.cz - pz) > R + C * 2.5) cells.delete(k);
        busy = true;
      }
      if (!busy) return;
      const t0 = performance.now();
      while (pending.length && performance.now() - t0 < budgetMs) { const [, a, b, k] = pending.shift(); cells.set(k, { cx: (a + 0.5) * C, cz: (b + 0.5) * C, d: gen(a, b) }); }
      if (!pending.length) { busy = false; rebuild(px, pz); }
    },
    // 처음 시작할 때 한꺼번에
    fill(px, pz) { lastKey = ''; S.update(px, pz, 1e9); },
    dispose() { for (const t in M) { scene.remove(M[t]); M[t].dispose(); } cells.clear(); },
  };
  return S;
}
