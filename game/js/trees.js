// 🌳 가로수 · 공원 나무: 길마다 다른 나무 (느티 · 은행 · 메타세쿼이아 · 벚 · 플라타너스 · 이팝 · 먼나무), 계절마다 다른 잎
import * as THREE from 'three';

// 계절: 설정에서 고른 것 → 없으면 오늘 날짜
export function season() {
  const s = globalThis.__rkSeason; if (s === 'spring' || s === 'summer' || s === 'autumn' || s === 'winter') return s;
  const m = new Date().getMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 9 ? 'summer' : m >= 10 && m <= 11 ? 'autumn' : 'winter';
}
const shade = (y, lo = 0.68, up = 0.46) => lo + Math.max(0, Math.min(1, (y + 0.9) / 1.8)) * up;
function pack(list) { // list: [geo, 모양 바꾸기(v)]
  const pos = [], nor = [], col = [], v = new THREE.Vector3();
  for (const [g0, f, c0] of list) {
    const g = g0.index ? g0.toNonIndexed() : g0; const P = g.attributes.position.array;
    for (let i = 0; i < P.length; i += 9) {
      const t = [0, 3, 6].map((k) => { v.set(P[i + k], P[i + k + 1], P[i + k + 2]); f(v); return v.clone(); });
      const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize();
      for (const q of t) { const r = q.length() || 1; pos.push(q.x, q.y, q.z); nor.push(n.x * 0.5 + q.x / r * 0.5, n.y * 0.5 + q.y / r * 0.5, n.z * 0.5 + q.z / r * 0.5); const c = c0 ? c0 : shade(q.y); col.push(c * 0.96, c, c * 0.92); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const ico = (r, d) => new THREE.IcosahedronGeometry(r, d), at = (x, y, z, sx = 1, sy = 1, sz = 1) => (v) => { v.set(v.x * sx + x, v.y * sy + y, v.z * sz + z); };
const bump = (v, a) => { const j = 1 + Math.sin(v.x * 7.3 + v.y * 4.1 + v.z * 5.7) * a; v.multiplyScalar(j); };
const GEOS = {
  // 은행나무: 위로 좁아지는 길쭉한 모양
  ginkgo: () => pack([[ico(1, 1), (v) => { const t = (v.y + 1) / 2, k = 0.86 - 0.52 * t * t; v.x *= k; v.z *= k; v.y *= 1.5; bump(v, 0.09); }], [ico(0.5, 0), at(0.36, -0.55, 0.2)], [ico(0.46, 0), at(-0.38, -0.3, -0.24)], [ico(0.4, 0), at(0.05, 0.5, 0.32)]]),
  // 메타세쿼이아: 높고 뾰족한 층층 (담양 · 광주 길가)
  meta: () => pack([0, 1, 2, 3, 4, 5].map((k) => [new THREE.ConeGeometry(0.66 - k * 0.1, 1.15 - k * 0.07, 8, 1, true), (v) => { const a = k * 1.3, c = Math.cos(a), s = Math.sin(a), x = v.x * c - v.z * s, z = v.x * s + v.z * c; v.set(x, v.y - 1.05 + k * 0.42, z); bump(v, 0.08); }])),
  // 벚나무 · 이팝나무: 옆으로 넓게 퍼진 우산
  cherry: () => pack([[ico(0.8, 1), at(0, 0.12, 0, 1.15, 0.62, 1.15)], [ico(0.62, 0), at(0.78, -0.08, 0.15, 1, 0.7, 1)], [ico(0.6, 0), at(-0.72, -0.05, 0.34, 1, 0.7, 1)], [ico(0.58, 0), at(-0.18, -0.1, -0.8, 1, 0.7, 1)], [ico(0.5, 0), at(0.3, -0.05, 0.78, 1, 0.7, 1)], [ico(0.46, 0), at(0.15, 0.42, -0.1, 1, 0.8, 1)]]),
  // 플라타너스: 뭉게뭉게 두 층
  plane: () => pack([[ico(0.86, 1), (v) => { at(0, -0.3, 0, 1.05, 0.8, 1.05)(v); bump(v, 0.1); }], [ico(0.7, 1), (v) => { at(0.12, 0.62, -0.08, 1, 0.85, 1)(v); bump(v, 0.1); }], [ico(0.45, 0), at(0.75, 0.05, 0.3)], [ico(0.42, 0), at(-0.7, 0.2, -0.3)]]),
  // 먼나무 · 후박나무: 겨울에도 푸른 동글동글한 나무
  holly: () => pack([[ico(0.92, 1), (v) => { v.y *= 0.95; bump(v, 0.05); }], [ico(0.34, 0), at(0.6, -0.4, 0.4)], [ico(0.3, 0), at(-0.55, 0.45, 0.35)]]),
  // 잎이 진 가지
  bare: () => { const L = []; let q = 1; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; const limb = (x, y, z, dx, dy, dz, l, r) => { const g = new THREE.CylinderGeometry(r * 0.35, r, l, 3, 1, true), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); L.push([g, (v) => { v.y += l / 2; v.applyQuaternion(Q); v.x += x; v.y += y; v.z += z; }, 0.62 + rnd() * 0.25]); };
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + rnd() * 0.4, up = 0.75 + rnd() * 0.7, y = -1.05 + (k % 4) * 0.2, l = 1 + rnd() * 0.45, dx = Math.cos(a), dz = Math.sin(a), n = Math.hypot(1, up); limb(0, y, 0, dx, up, dz, l, 0.055); for (let j = 0; j < 3; j++) { const t = 0.42 + j * 0.22, b = a + (j % 2 ? 0.75 : -0.75) + (rnd() - 0.5) * 0.4; limb((dx / n) * l * t, y + (up / n) * l * t, (dz / n) * l * t, Math.cos(b), 0.9 + rnd() * 0.6, Math.sin(b), 0.5 + rnd() * 0.3, 0.026); } }
    limb(0, -1.1, 0, 0.06, 1, 0.04, 1.9, 0.07); return pack(L); },
};
// 멀리 있는 나무: 같은 생김새를 아주 적은 면으로 (멀어서 차이가 안 보여요)
const LOWS = {
  lump: () => pack([[ico(1, 0), (v) => v.multiplyScalar(1.02)]]),
  ginkgo: () => pack([[ico(1, 0), (v) => { const t = (v.y + 1) / 2, k = 0.92 - 0.5 * t * t; v.x *= k; v.z *= k; v.y *= 1.5; }]]),
  meta: () => pack([[new THREE.ConeGeometry(0.68, 2.2, 6, 1, true), at(0, -0.5, 0)], [new THREE.ConeGeometry(0.42, 1.5, 5, 1, true), at(0, 0.75, 0)]]),
  cherry: () => pack([[ico(1, 0), at(0, 0.02, 0, 1.28, 0.62, 1.28)]]),
  plane: () => pack([[ico(0.9, 0), at(0, -0.3, 0, 1.1, 0.82, 1.1)], [ico(0.74, 0), at(0.1, 0.6, -0.06, 1, 0.86, 1)]]),
  holly: () => pack([[ico(1, 0), (v) => v]]),
  bare: () => pack([0, 1, 2, 3, 4, 5, 6].map((k) => { const a = k * 0.9, dx = Math.cos(a), dz = Math.sin(a), up = 1.05, y = -1.05 + (k % 4) * 0.2, l = 1.35, n = Math.hypot(1, up), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / n, up / n, dz / n)); return [new THREE.CylinderGeometry(0.03, 0.09, l, 3, 1, true), (v) => { v.y += l / 2; v.applyQuaternion(Q); v.y += y; }, 0.9]; })),
};
const lowC = {}; const lowOf = (k) => lowC[k] || (lowC[k] = LOWS[k] && LOWS[k]());
const cache = {}; const geoOf = (k) => cache[k] || (cache[k] = GEOS[k]());
// 나무 종류: [모양, 몸통 굵기, 몸통 높이, 몸통 색, 크기(옆 · 위), 잎 높이, 계절 색 { spring, summer, autumn, winter } — null 이면 가지만]
const KINDS = {
  zelk: { g: null, tr: 0.2, th: 3.5, bark: 0x6a5140, sx: 2.35, sy: 2.25, y: 4.9, c: { spring: ['#7fae48', '#8bb850'], summer: ['#4d8a38', '#5a9540', '#437c34'], autumn: ['#c8742e', '#b85a2c', '#d08a36'], winter: null } },
  ginkgo: { g: 'ginkgo', tr: 0.17, th: 3.7, bark: 0x6b5c4b, sx: 1.95, sy: 2.05, y: 5.6, c: { spring: ['#a5c453', '#98ba4a'], summer: ['#6f9c3a', '#7ba544'], autumn: ['#f2c42c', '#eab820', '#f6d24a'], winter: null } },
  meta: { g: 'meta', tr: 0.2, th: 3.2, bark: 0x7a4c34, sx: 2.1, sy: 2.7, y: 6, c: { spring: ['#86ad52'], summer: ['#467f3e', '#528a45'], autumn: ['#b2622c', '#a85428'], winter: ['#7e5234', '#74492e'] } },
  cherry: { g: 'cherry', tr: 0.2, th: 2.9, bark: 0x5d4641, sx: 2.5, sy: 2.4, y: 4.2, c: { spring: ['#f6c3d3', '#f3b4c8', '#fad6e0'], summer: ['#4f8f42', '#5a9a4a'], autumn: ['#c9482c', '#d8642e'], winter: null } },
  plane: { g: 'plane', tr: 0.24, th: 3.9, bark: 0xa9a58f, sx: 2.3, sy: 2.4, y: 5.5, c: { spring: ['#92b85c'], summer: ['#6b9b48', '#76a552'], autumn: ['#b88c3a', '#a87a34'], winter: null } },
  ipap: { g: 'cherry', tr: 0.17, th: 3.2, bark: 0x73675a, sx: 2.1, sy: 2.7, y: 4.7, c: { spring: ['#eef2e4', '#e2ead2'], summer: ['#5c9550', '#66a058'], autumn: ['#c0a43c', '#ab9a3e'], winter: null } },
  holly: { g: 'holly', tr: 0.17, th: 3, bark: 0x7d7a70, sx: 2, sy: 2.05, y: 4.4, c: { spring: ['#4c7f40'], summer: ['#3b7038', '#44793e'], autumn: ['#3b6c38'], winter: ['#3f7040', '#4a7a42', '#386639'] } },
  pine: { g: 'plane', tr: 0.19, th: 4.3, bark: 0x8a4e33, sx: 1.9, sy: 1.5, y: 5.7, c: { spring: ['#3f6d3a'], summer: ['#36643a'], autumn: ['#37623a'], winter: ['#3a6540', '#426c42'] } },
};
const STREET = ['zelk', 'ginkgo', 'meta', 'cherry', 'plane', 'ipap', 'holly', 'pine', 'ginkgo', 'zelk'];
const WSTREET = ['zelk', 'holly', 'meta', 'cherry', 'pine', 'ginkgo', 'holly', 'pine', 'ginkgo', 'plane']; // 겨울엔 늘 푸른 나무가 조금 더 많이
const h32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0); };
export const streetKind = (name) => { const L = season() === 'winter' ? WSTREET : STREET; return L[h32(String(name)) % L.length]; }; // 같은 길에는 같은 나무
export const parkKind = (r) => { const L = season() === 'winter' ? ['holly', 'pine', 'zelk', 'pine', 'cherry', 'holly', 'meta'] : ['zelk', 'cherry', 'holly', 'pine', 'plane', 'ginkgo', 'meta', 'zelk']; return L[Math.floor(r * L.length) % L.length]; };

// 나무들을 종류별로 모아 한꺼번에 그려요. Inst: 세계 쪽 묶음 그리개, lump: 느티나무 모양, cyl: 둥근 기둥
export class TreeSet {
  constructor(Inst, cyl, lump, leaf, trunk) { this.I = Inst; this.leaf = leaf; this.tr = new Inst(cyl, trunk); this.lump = lump; this.sets = {}; this.season = season(); }
  add(kind, x, y, z, s, r) {
    const K = KINDS[kind] || KINDS.zelk, cols = K.c[this.season], g = cols ? K.g || 'lump' : 'bare';
    const set = this.sets[g] || (this.sets[g] = new this.I(g === 'lump' ? this.lump : geoOf(g), this.leaf)), r2 = (r * 7.31) % 1, r3 = (r * 13.7) % 1;
    this.tr.add(x, y + (K.th / 2) * s, z, r * 6, K.tr * s, K.th * s, K.tr * s, K.bark);
    const col = new THREE.Color(cols ? cols[Math.floor(r2 * cols.length)] : K.bark); if (!cols) col.lerp(new THREE.Color(0xb7a592), 0.3); // 겨울 가지는 햇빛에 바랜 색 col.offsetHSL(0, 0, (r3 - 0.5) * 0.05);
    const tall = 0.9 + r3 * 0.22; set.add(x, y + (cols ? K.y : K.y - 0.35) * s, z, r * 6.28, K.sx * s, K.sy * s * tall, K.sx * s, col);
  }
  build(scene, o = {}) { let first = null; this.tr.build(scene, { ...o, far: o.far ? 1300 : undefined, cut: o.cut ? o.cut * 0.62 : undefined, near: 0 }); for (const k in this.sets) { const m = this.sets[k].build(scene, o.near ? { ...o, low: lowOf(k) } : o); if (!first) first = m; } return first; }
}
