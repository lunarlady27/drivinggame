// 🏪 가게 안으로 들어가기: 1층 가게 간판 앞에서 E → 가게 안 (땅 밑에 따로 만든 방)
// 가게마다 이름 · 메뉴 · 가격이 달라요 (김밥집도 집집마다 대표 김밥이 달라요)
import * as THREE from 'three';
import { buildPed } from './models.js';

// 간판 그림(world.js STORES)과 같은 순서
export const STORE_KINDS = [
  ['행복치킨', 'chicken'], ['빛고을약국', 'pharmacy'], ['든든김밥', 'kimbap'], ['24시 편의점', 'conv'],
  ['엄마손분식', 'kimbap'], ['헤어살롱', 'hair'], ['한빛수학학원', 'academy'], ['정육식당', 'bbq'],
  ['카페 무등', 'cafe'], ['크린세탁', 'laundry'], ['밝은안경', 'glasses'], ['꽃집', 'flower'],
  ['동네빵집', 'bakery'], ['코인노래방', 'karaoke'], ['김밥이랑', 'kimbap'], ['반찬가게', 'sidedish'],
];

// 김밥 도감 (14가지)
export const KIMBAP = [
  ['기본김밥', 3000, '🍙'], ['참치김밥', 4000, '🐟'], ['치즈김밥', 4000, '🧀'], ['돈까스김밥', 4500, '🍖'], ['땡초김밥', 4000, '🌶️'],
  ['멸치김밥', 4000, '🐟'], ['소고기김밥', 4500, '🥩'], ['계란말이김밥', 4500, '🥚'], ['샐러드김밥', 4500, '🥗'], ['꼬마김밥', 3500, '🍘'],
  ['충무김밥', 5000, '🦑'], ['누드김밥', 4500, '🍙'], ['제육김밥', 4500, '🐖'], ['크림치즈김밥', 5000, '🧈'],
];
const siBUNSIK = [['라면', 4000, '🍜'], ['떡볶이', 4000, '🌶️'], ['순대', 4000, '🍢'], ['어묵', 3000, '🍢'], ['쫄면', 6000, '🍝'], ['김치찌개', 7000, '🍲'], ['돈까스', 8000, '🍛'], ['오므라이스', 7000, '🍳'], ['우동', 5000, '🍜'], ['라볶이', 5500, '🍝']];
const siMENUS = {
  chicken: [['후라이드 치킨', 18000, '🍗'], ['양념 치킨', 19000, '🍗'], ['간장 치킨', 19000, '🍗'], ['반반 치킨', 19000, '🍗'], ['파닭', 20000, '🍗'], ['치즈볼', 4000, '🧀'], ['콜라 1.25L', 2500, '🥤']],
  conv: [['삼각김밥', 1300, '🍙'], ['컵라면', 1500, '🍜'], ['바나나우유', 1700, '🍌'], ['아이스크림', 1500, '🍦'], ['생수', 900, '💧'], ['과자', 1800, '🍪'], ['도시락', 4900, '🍱'], ['핫바', 2500, '🌭']],
  pharmacy: [['밴드', 2000, '🩹'], ['소화제', 3000, '💊'], ['비타민', 12000, '💊'], ['마스크 5장', 3000, '😷'], ['피로회복 음료', 1000, '🧃']],
  cafe: [['아메리카노', 3500, '☕'], ['카페라떼', 4500, '☕'], ['딸기 스무디', 5500, '🍓'], ['초코 케이크', 6000, '🍰'], ['아이스티', 4000, '🧋'], ['크로플', 5000, '🧇']],
  bakery: [['소보로빵', 2000, '🍞'], ['단팥빵', 2000, '🍞'], ['크림빵', 2500, '🥐'], ['식빵', 4000, '🍞'], ['딸기 케이크', 28000, '🎂'], ['고로케', 2500, '🥟'], ['소금빵', 3000, '🥐']],
  bbq: [['삼겹살 1인분', 15000, '🥓'], ['목살 1인분', 15000, '🥩'], ['돼지갈비', 17000, '🍖'], ['물냉면', 8000, '🍜'], ['된장찌개', 3000, '🍲'], ['공깃밥', 1000, '🍚']],
  flower: [['장미 한 송이', 3000, '🌹'], ['튤립 꽃다발', 25000, '🌷'], ['해바라기', 5000, '🌻'], ['작은 화분', 12000, '🪴']],
  glasses: [['시력 검사', 0, '👓'], ['안경 맞추기', 89000, '👓'], ['선글라스', 59000, '🕶️'], ['안경 닦이', 1000, '🧽']],
  hair: [['커트', 15000, '💇'], ['아이 커트', 10000, '💇'], ['염색', 50000, '🎨'], ['파마', 70000, '💆']],
  karaoke: [['노래 30분', 5000, '🎤'], ['노래 1시간', 9000, '🎤'], ['음료수', 1500, '🥤']],
  laundry: [['와이셔츠', 2000, '👔'], ['정장', 9000, '🧥'], ['운동화 빨래', 6000, '👟'], ['이불', 15000, '🛏️']],
  academy: [['수학 문제집', 15000, '📘'], ['한 달 수업', 250000, '✏️'], ['체험 수업', 0, '📝']],
  sidedish: [['멸치볶음', 5000, '🐟'], ['김치 1kg', 9000, '🥬'], ['잡채', 7000, '🍝'], ['장조림', 8000, '🥩'], ['계란말이', 5000, '🥚'], ['나물 3종', 6000, '🥗']],
};
const siTHEME = {
  kimbap: { wall: 0xfff4d6, floor: ['#d9c7a3', '#c9b58f'], counter: 0xb07a3c, accent: '#f2b705' },
  chicken: { wall: 0xfde7d9, floor: ['#c94a3a', '#b33f31'], counter: 0x7a3a20, accent: '#d62d20' },
  conv: { wall: 0xf3f6f4, floor: ['#e8ebe9', '#d7dcd9'], counter: 0x2b9a48, accent: '#2b9a48' },
  pharmacy: { wall: 0xf4fbf6, floor: ['#e6efe9', '#d6e3da'], counter: 0x0f7a3d, accent: '#0f7a3d' },
  cafe: { wall: 0xe9dccb, floor: ['#7a5a40', '#6b4e37'], counter: 0x3b2a20, accent: '#3b2a20' },
  bakery: { wall: 0xfbefd9, floor: ['#e8d2a8', '#dcc394'], counter: 0xa8743a, accent: '#7a4a14' },
  bbq: { wall: 0xe8ddd0, floor: ['#6d6a66', '#5d5a56'], counter: 0x5a2a1a, accent: '#8e1b1b' },
  default: { wall: 0xf1f1ef, floor: ['#d6d6d2', '#c6c6c2'], counter: 0x6b7480, accent: '#1d4f91' },
};
const siFOODY = new Set(['kimbap', 'chicken', 'cafe', 'bakery', 'bbq']);

// 같은 가게는 언제나 같게 (건물 번호로 섞기)
function siRng(seed) { let k = (Math.floor(Math.abs(seed)) % 2147483646) + 1; return () => ((k = (k * 16807) % 2147483647) / 2147483647); }

export function shopInfo(slot, dong) {
  const [brand, kind] = STORE_KINDS[slot.kind] || STORE_KINDS[3];
  const r = siRng(slot.bi * 7919 + slot.kind * 131 + 17);
  const branch = dong ? `${dong}점` : '';
  let menu, special = null, owner = ['사장님', '이모님', '삼촌', '할머니', '사장님 부부'][Math.floor(r() * 5)];
  if (kind === 'kimbap') {
    // 김밥집마다 다른 김밥 6~8가지 + 분식 3~5가지, 가격도 조금씩 달라요
    const pool = KIMBAP.slice(1).sort(() => r() - 0.5);
    const n = 5 + Math.floor(r() * 3);
    const kb = [KIMBAP[0], ...pool.slice(0, n)];
    special = kb[1 + Math.floor(r() * n)][0];
    const bs = siBUNSIK.slice().sort(() => r() - 0.5).slice(0, 3 + Math.floor(r() * 3));
    const dp = [-500, 0, 0, 500][Math.floor(r() * 4)];
    menu = [...kb, ...bs].map(([n, p, e]) => ({ n, p: Math.max(1000, p + dp), e, k: KIMBAP.some((q) => q[0] === n) }));
  } else {
    const base = siMENUS[kind] || siMENUS.conv;
    menu = base.filter(() => r() > 0.12).map(([n, p, e]) => ({ n, p: p ? Math.round((p * (0.9 + r() * 0.25)) / 100) * 100 : 0, e }));
    if (!menu.length) menu = base.map(([n, p, e]) => ({ n, p, e }));
    if (siFOODY.has(kind)) special = menu[Math.floor(r() * menu.length)].n;
  }
  const hours = kind === 'conv' ? '24시간' : `${8 + Math.floor(r() * 3)}:00 ~ ${20 + Math.floor(r() * 3)}:00`;
  return { brand, kind, name: `${brand}${branch ? ' ' + branch : ''}`, menu, special, owner, hours, seed: slot.bi * 31 + slot.kind };
}

// ---- 방 만들기 ----
const siBOX = new THREE.BoxGeometry(1, 1, 1);
const siMatCache = new Map();
const siM = (c) => { let m = siMatCache.get(c); if (!m) siMatCache.set(c, m = new THREE.MeshBasicMaterial({ color: c })); return m; };
// 빛을 안 써도 입체로 보이게: 윗면 밝게 · 옆면 조금 어둡게 (MeshBasic + 색 3가지)
function siShade(c, k) { const col = new THREE.Color(c); col.multiplyScalar(k); return col.getHex(); }
function siBlock(g, x, y, z, sx, sy, sz, c) {
  const mats = [siM(siShade(c, 0.82)), siM(siShade(c, 0.82)), siM(siShade(c, 1.0)), siM(siShade(c, 0.6)), siM(siShade(c, 0.9)), siM(siShade(c, 0.9))];
  const m = new THREE.Mesh(siBOX, mats); m.position.set(x, y + sy / 2, z); m.scale.set(sx, sy, sz); g.add(m); return m;
}
function siCanvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function siFloorTex(a, b) { const t = siCanvasTex(128, 128, (g) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * 32, j * 32, 32, 32); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function siMenuBoard(info, accent) {
  return siCanvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#1f1f1f'; g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, 0, w, 92);
    g.fillStyle = '#fff'; g.font = '900 58px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(info.name, w / 2, 48);
    const L = info.menu.slice(0, 14), cols = L.length > 7 ? 2 : 1, rows = Math.ceil(L.length / cols);
    const rh = Math.min(56, (h - 110) / rows);
    g.font = `700 ${Math.round(rh * 0.62)}px "Noto Sans KR", sans-serif`;
    L.forEach((m, i) => {
      const c = Math.floor(i / rows), r = i % rows, x0 = 40 + c * (w / cols), y = 120 + r * rh + rh / 2;
      g.textAlign = 'left'; g.fillStyle = m.n === info.special ? '#ffd23f' : '#fff'; g.fillText((m.n === info.special ? '⭐ ' : '') + m.n, x0, y);
      g.textAlign = 'right'; g.fillStyle = '#ffe9a8'; g.fillText(m.p ? m.p.toLocaleString() : '무료', x0 + w / cols - 80, y);
    });
  });
}

export function buildShopRoom(info) {
  const T = siTHEME[info.kind] || siTHEME.default;
  const g = new THREE.Group();
  const W = 9, D = 11, H = 3.2; // 가로 · 세로 · 높이 (m)
  // 바닥 · 벽 · 천장
  const ft = siFloorTex(...T.floor); ft.repeat.set(W / 1.2, D / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ft })); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), siM(0xf7f7f5)); ceil.position.y = H; g.add(ceil);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5).rotateX(Math.PI / 2), siM(0xffffff)); p.position.set(i * 2.8, H - 0.01, j * 2.5); g.add(p); }
  const wall = (x, z, w, ry, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), siM(c)); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m); return m; };
  wall(0, D / 2, W, Math.PI, siShade(T.wall, 0.92)); // 뒷벽
  wall(-W / 2, 0, D, Math.PI / 2, siShade(T.wall, 0.85)); wall(W / 2, 0, D, -Math.PI / 2, siShade(T.wall, 0.85));
  wall(0, -D / 2, W, 0, siShade(T.wall, 0.95)); // 앞벽 (문 · 유리창)
  // 아래 걸레받이
  siBlock(g, 0, 0, D / 2 - 0.03, W, 0.12, 0.06, 0x555555);
  // 앞: 유리문 + 쇼윈도 (밖이 밝게 보이게)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, 2.3), siM(0xcfe6f2)); glass.position.set(0, 1.35, -D / 2 + 0.02); g.add(glass);
  for (let x = -W / 2 + 0.5; x <= W / 2 - 0.5; x += 2) siBlock(g, x, 0, -D / 2 + 0.05, 0.08, 2.5, 0.08, 0x8a9096);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.2), siM(0xe9f5fb)); door.position.set(0, 1.1, -D / 2 + 0.04); g.add(door);
  siBlock(g, 0.45, 1.0, -D / 2 + 0.12, 0.06, 0.25, 0.06, 0xc0c0c0); // 손잡이
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.35), new THREE.MeshBasicMaterial({ map: siCanvasTex(256, 56, (c, w, h) => { c.fillStyle = '#1f8a4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🚪 나가기 (E)', w / 2, h / 2 + 2); }) }));
  exitSign.position.set(0, 2.55, -D / 2 + 0.06); g.add(exitSign);
  const col = [];
  const solid = (x, z, sx, sz) => col.push({ x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2 });
  // 계산대 (뒤쪽)
  const cz = D / 2 - 2.0;
  siBlock(g, -1.2, 0, cz, 4.2, 1.0, 0.7, T.counter); siBlock(g, -1.2, 1.0, cz, 4.3, 0.05, 0.8, 0xeeeeee); solid(-1.2, cz, 4.2, 0.7);
  siBlock(g, -2.6, 1.05, cz, 0.45, 0.3, 0.35, 0x2a2a2a); // 계산기(포스)
  // 메뉴판
  const mb = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6 * 0.5), new THREE.MeshBasicMaterial({ map: siMenuBoard(info, T.accent) }));
  mb.position.set(-0.6, 2.35, D / 2 - 0.03); mb.rotation.y = Math.PI; g.add(mb);
  // 직원
  const clerk = buildPed(info.seed % 997 / 997 + 0.001); clerk.position.set(-1.2, 0, D / 2 - 1.2); clerk.rotation.y = Math.PI; g.add(clerk);
  const people = [clerk];
  const r = siRng(info.seed + 5);
  if (siFOODY.has(info.kind)) {
    // 식탁 · 의자 (손님이 앉아 있기도)
    const tables = [[-2.6, -1.2], [0.4, -1.2], [2.9, -1.2], [-2.6, 1.4], [2.9, 1.4]];
    for (const [tx, tz] of tables) {
      siBlock(g, tx, 0.72, tz, 1.3, 0.05, 0.8, 0xd8c3a0); siBlock(g, tx, 0, tz, 0.1, 0.72, 0.1, 0x555555); solid(tx, tz, 1.3, 0.8);
      for (const sx of [-0.75, 0.75]) { siBlock(g, tx + sx, 0, tz, 0.4, 0.45, 0.4, 0x8a4a2a); }
      if (r() < 0.45) { const p = buildPed(r()); p.position.set(tx + (r() < 0.5 ? -0.75 : 0.75), -0.25, tz); p.rotation.y = p.position.x < tx ? Math.PI / 2 : -Math.PI / 2; g.add(p); people.push(p); siBlock(g, tx, 0.77, tz, 0.35, 0.06, 0.25, 0xffffff); }
    }
    // 주방 냉장고 · 물통
    siBlock(g, 3.4, 0, D / 2 - 0.6, 1.2, 2.0, 0.7, 0xdfe3e6); solid(3.4, D / 2 - 0.6, 1.2, 0.7);
    siBlock(g, 1.6, 1.05, cz, 0.5, 0.25, 0.4, 0xc0c0c0);
  } else if (info.kind === 'conv' || info.kind === 'pharmacy' || info.kind === 'flower' || info.kind === 'sidedish') {
    // 진열대 · 냉장고
    const prod = [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0xe67e22, 0x9b59b6, 0xffffff, 0x1abc9c];
    for (const sx of [-2.5, 0, 2.5]) {
      siBlock(g, sx, 0, 0, 1.0, 1.5, 4.0, 0xcfd4d8); solid(sx, 0, 1.0, 4.0);
      for (let lv = 0; lv < 3; lv++) for (let k = 0; k < 8; k++) for (const side of [-1, 1]) siBlock(g, sx + side * 0.36, 0.25 + lv * 0.45, -1.75 + k * 0.5, 0.2, 0.3, 0.38, prod[Math.floor(r() * prod.length)]);
    }
    for (let k = 0; k < 4; k++) { siBlock(g, W / 2 - 0.45, 0, -2.5 + k * 1.4, 0.8, 2.1, 1.3, 0xe8eef2); for (let lv = 0; lv < 4; lv++) siBlock(g, W / 2 - 0.86, 0.3 + lv * 0.45, -2.5 + k * 1.4, 0.04, 0.3, 1.1, prod[Math.floor(r() * prod.length)]); }
    solid(W / 2 - 0.45, -0.4, 0.8, 5.6);
  } else {
    // 의자 · 소파 · 선반 (미용실 · 안경 · 노래방 · 세탁 · 학원 · 약국 말고 나머지)
    for (let k = 0; k < 3; k++) { siBlock(g, -W / 2 + 0.5, 0, -2.5 + k * 1.8, 0.6, 0.5, 1.4, 0x3a4a6b); solid(-W / 2 + 0.5, -2.5 + k * 1.8, 0.6, 1.4); }
    for (let k = 0; k < 3; k++) { siBlock(g, W / 2 - 0.3, 0.2, -2.5 + k * 1.8, 0.3, 1.6, 1.2, 0xd8d8d8); siBlock(g, W / 2 - 0.46, 0.8, -2.5 + k * 1.8, 0.02, 0.9, 0.9, 0xbfe0f0); }
    solid(W / 2 - 0.3, -0.7, 0.3, 5.0);
  }
  // 화분
  siBlock(g, -W / 2 + 0.5, 0, D / 2 - 0.6, 0.5, 0.5, 0.5, 0x8a5a3a); siBlock(g, -W / 2 + 0.5, 0.5, D / 2 - 0.6, 0.7, 0.9, 0.7, 0x2f8a3a);
  solid(-W / 2 + 0.5, D / 2 - 0.6, 0.5, 0.5);
  return {
    group: g, W, D, H, col, people,
    counter: { x: -1.2, z: cz - 0.9 }, door: { x: 0, z: -D / 2 + 0.7 },
    dispose() { g.traverse((o) => { if (!o.isMesh || people.some((p) => p === o || p.getObjectById(o.id))) return; if (o.geometry && o.geometry !== siBOX) o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.map && m.map.dispose) { m.map.dispose(); m.dispose(); } }); },
  };
}

// 방 안 걷기: 벽 · 가구에 막혀요 (방 기준 좌표)
export function roomMove(room, x, z, nx, nz) {
  const m = 0.3, W = room.W / 2 - m, D = room.D / 2 - m;
  nx = Math.max(-W, Math.min(W, nx)); nz = Math.max(-D, Math.min(D, nz));
  for (const b of room.col) {
    if (nx > b.x0 - m && nx < b.x1 + m && nz > b.z0 - m && nz < b.z1 + m) {
      // 들어가기 전 쪽으로 밀어내기 (축별로)
      if (!(x > b.x0 - m && x < b.x1 + m)) nx = x; else if (!(z > b.z0 - m && z < b.z1 + m)) nz = z; else { nx = x; nz = z; }
    }
  }
  return [nx, nz];
}

// ---- 🏠 우리 집 (거실 + 침실) ----
function siTvTex(ch) {
  const CH = [['📺 빛고을 뉴스', '#1d4f91', ['오늘 광주는 맑음 ☀️', '출근길 버스가 늘었어요', '무등산 단풍이 한창이에요']], ['🧸 만화 채널', '#e67e22', ['꼬마 버스의 모험 🚌', '빵빵! 출발합니다', '다음 정류장은 행복동!']], ['⚾ 야구 중계', '#1e8a3a', ['9회 말 2아웃 ⚾', '홈런!!! 🎉', '응원가가 울려 퍼져요']], ['🎵 음악 방송', '#8e44ad', ['오늘의 1위 🎤', '신나는 댄스 무대', '앵콜! 앵콜!']]];
  const [t, c, lines] = CH[ch % CH.length];
  return siCanvasTex(512, 288, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c); gr.addColorStop(1, '#111'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 40px "Noto Sans KR", sans-serif'; g.fillText(t, w / 2, 60);
    g.font = '700 30px "Noto Sans KR", sans-serif'; lines.forEach((l, i) => g.fillText(l, w / 2, 130 + i * 48));
  });
}
export function buildHomeRoom(info) {
  const g = new THREE.Group();
  const W = 10, D = 11, H = 2.6;
  const ft = siFloorTex('#c9a27a', '#bf976e'); ft.repeat.set(W / 1.5, D / 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ft })); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), siM(0xfafaf7)); ceil.position.y = H; g.add(ceil);
  const wall = (x, z, w, ry, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), siM(c)); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m); return m; };
  wall(0, D / 2, W, Math.PI, 0xf3ede2); wall(-W / 2, 0, D, Math.PI / 2, 0xe8e1d4); wall(W / 2, 0, D, -Math.PI / 2, 0xe8e1d4); wall(0, -D / 2, W, 0, 0xf0eadf);
  // 창문 (큰 거실창 — 밖이 밝게)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), siM(0xbfe3f5)); win.position.set(W / 2 - 0.02, 1.35, 1.2); win.rotation.y = -Math.PI / 2; g.add(win);
  // 현관문
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), siM(0x6b4a2f)); door.position.set(0, 1.05, -D / 2 + 0.03); g.add(door);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.3), new THREE.MeshBasicMaterial({ map: siCanvasTex(256, 56, (c, w, h) => { c.fillStyle = '#1f8a4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🚪 나가기 (E)', w / 2, h / 2 + 2); }) }));
  sign.position.set(0, 2.3, -D / 2 + 0.05); g.add(sign);
  siBlock(g, 0, 0, -D / 2 + 0.8, 1.6, 0.08, 1.2, 0x8a8a80); // 현관 바닥
  const col = []; const solid = (x, z, sx, sz) => col.push({ x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2 });
  // 거실: 소파 · 탁자 · TV
  siBlock(g, -2.6, 0, -1.0, 2.4, 0.45, 0.9, 0x4a6a8a); siBlock(g, -2.6, 0.45, -1.4, 2.4, 0.5, 0.2, 0x3f5d7a); solid(-2.6, -1.0, 2.4, 0.9);
  siBlock(g, -2.6, 0, 0.6, 1.2, 0.4, 0.7, 0x8a5a3a); solid(-2.6, 0.6, 1.2, 0.7);
  siBlock(g, -2.6, 0, 2.6, 2.2, 0.5, 0.45, 0x2a2a2a); solid(-2.6, 2.6, 2.2, 0.45);
  const tvMat = new THREE.MeshBasicMaterial({ map: siTvTex(0) });
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.07), tvMat); tv.position.set(-2.6, 1.15, 2.55); tv.rotation.y = Math.PI; g.add(tv);
  siBlock(g, -2.6, 0.6, 2.62, 2.0, 1.15, 0.05, 0x111111);
  // 부엌: 냉장고 · 싱크대 · 식탁
  siBlock(g, 3.9, 0, -3.8, 1.0, 1.9, 0.8, 0xdde3e8); solid(3.9, -3.8, 1.0, 0.8);
  siBlock(g, 3.9, 0, -2.2, 1.0, 0.9, 2.2, 0xe9e2d6); siBlock(g, 3.9, 0.9, -2.2, 1.05, 0.04, 2.25, 0x555555); solid(3.9, -2.2, 1.0, 2.2);
  siBlock(g, 2.2, 0.72, -2.4, 1.2, 0.05, 0.9, 0xd8c3a0); siBlock(g, 2.2, 0, -2.4, 0.1, 0.72, 0.1, 0x555555); solid(2.2, -2.4, 1.2, 0.9);
  for (const dz of [-0.6, 0.6]) siBlock(g, 2.2 + dz, 0, -3.15, 0.4, 0.45, 0.4, 0x8a5a3a);
  // 침실(안쪽): 침대 · 옷장 · 책상
  siBlock(g, 3.2, 0, 3.6, 2.0, 0.45, 2.3, 0xf2f2f2); siBlock(g, 3.2, 0.45, 4.5, 2.0, 0.15, 0.5, 0xffffff); siBlock(g, 3.2, 0.45, 3.2, 2.0, 0.12, 1.4, 0x5d8fd1); siBlock(g, 3.2, 0, 4.85, 2.1, 0.9, 0.12, 0x8a5a3a); solid(3.2, 3.6, 2.0, 2.3);
  siBlock(g, 0.6, 0, 5.1, 1.8, 2.1, 0.6, 0xc9b38a); solid(0.6, 5.1, 1.8, 0.6);
  siBlock(g, -4.3, 0.72, 4.2, 0.8, 0.05, 1.4, 0xd8c3a0); siBlock(g, -4.3, 0, 4.2, 0.7, 0.72, 0.1, 0x555555); solid(-4.3, 4.2, 0.8, 1.4);
  // 화분 · 러그
  siBlock(g, -4.5, 0, -4.6, 0.5, 0.5, 0.5, 0x8a5a3a); siBlock(g, -4.5, 0.5, -4.6, 0.7, 0.9, 0.7, 0x2f8a3a); solid(-4.5, -4.6, 0.5, 0.5);
  siBlock(g, -2.6, 0, 0.6, 3.0, 0.01, 2.2, 0xb34a4a);
  let ch = 0;
  return {
    group: g, W, D, H, col, people: [],
    door: { x: 0, z: -D / 2 + 0.7 }, counter: { x: 999, z: 999 },
    spots: [
      { x: 3.9, z: -3.0, r: 1.6, label: '🧊 냉장고 열기 (간식)', act: 'fridge' },
      { x: -2.6, z: 1.4, r: 1.5, label: '📺 TV 채널 바꾸기', act: 'tv', fn: () => { ch++; tvMat.map.dispose(); tvMat.map = siTvTex(ch); tvMat.needsUpdate = true; } },
      { x: 3.2, z: 2.0, r: 1.6, label: '🛏️ 자고 일어나기 (아침 7시)', act: 'sleep' },
      { x: 0.6, z: 4.4, r: 1.5, label: '👕 옷장 (옷 · 모습 바꾸기)', act: 'wardrobe' },
    ],
    dispose() { g.traverse((o) => { if (!o.isMesh) return; if (o.geometry && o.geometry !== siBOX) o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.map && m.map.dispose) { m.map.dispose(); m.dispose(); } }); },
  };
}
