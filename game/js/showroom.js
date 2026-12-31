import * as THREE from 'three';
import { buildVehicle, buildAvatar, ENV } from './models.js';
import { BY_ID } from './data.js';
import { canvasTex } from './util.js';

// 시작 화면용 차량 전시장
const LINEUP = [
  { id: 'zn_90', color: '#121315', a: -1.05, r: 15 },
  { id: 'sr_se6', color: '#79b2de', a: -0.7, r: 15.5 },
  { id: 'st_g', color: '#555b63', a: -0.36, r: 16 },
  { id: 'bm_m3', color: '#1c3a72', a: 0.36, r: 16 },
  { id: 'hb_grandia', color: '#eeeeec', a: 0.7, r: 15.5 },
  { id: 'sr_caravan', color: '#5a1922', a: 1.05, r: 15 },
  { id: 'hb_ionix5', color: '#b5bac0', a: 1.4, r: 14 },
  { id: 'sr_momo', color: '#e3bd2f', a: -1.4, r: 14 },
];

export class Showroom {
  constructor() {
    // ☀️ 맑은 날 동네 길가: 파란 하늘 · 잔디 · 뒤로 지나가는 길 · 둥근 나무 · 멀리 도시 (예전: 회색 차고)
    const s = this.scene = new THREE.Scene(); s.userData.noWarp = true; // 땅 높낮이는 운전하는 세상에만
    s.background = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3f8ff0'); gr.addColorStop(0.55, '#8fc6ff'); gr.addColorStop(1, '#e6f4ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    s.fog = new THREE.Fog(0xd7ecff, 70, 190);
    this.cam = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.3, 400);
    s.add(new THREE.HemisphereLight(0xdff0ff, 0x7aa35a, 1.15));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
    key.position.set(18, 30, 14); key.castShadow = true;
    const mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;
    key.shadow.mapSize.set(mob ? 1024 : 2048, mob ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
    key.shadow.bias = -0.0005; key.shadow.radius = 4;
    key.shadow.camera.updateProjectionMatrix();
    s.add(key);
    const fill = new THREE.DirectionalLight(0xcfe3ff, 0.6); fill.position.set(-16, 10, 6); s.add(fill);
    const std = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const plane = (w, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; s.add(o); return o; };
    // 잔디 · 뒤쪽 길(인도 · 차선)
    plane(400, 400, std(0x86c45f, 1), 0, 0, 0);
    plane(400, 14, std(0x50565e, 0.95), 0, 0.02, -24);
    plane(400, 4, std(0xcfd3d6, 0.9), 0, 0.03, -15);
    plane(400, 4, std(0xcfd3d6, 0.9), 0, 0.03, -33);
    const dash = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let x = -120; x <= 120; x += 8) plane(4, 0.22, dash, x, 0.04, -24);
    plane(400, 0.18, new THREE.MeshBasicMaterial({ color: 0xf2c418 }), 0, 0.04, -24.4);
    // 둥근 나무 (길 따라 + 무대 둘레)
    const trunkM = std(0x7a5a3c), leafMs = [std(0x4f9a3c, 0.85), std(0x63ad47, 0.85), std(0x3f8a36, 0.85)];
    const leafG = new THREE.IcosahedronGeometry(1, 1), trunkG = new THREE.CylinderGeometry(0.18, 0.24, 1, 8);
    const tree = (x, z, k) => { const t = new THREE.Mesh(trunkG, trunkM); t.scale.set(1, 2.4 * k, 1); t.position.set(x, 1.2 * k, z); t.castShadow = true; s.add(t); const l = new THREE.Mesh(leafG, leafMs[Math.abs(Math.round(x * 7 + z)) % 3]); l.scale.setScalar(1.9 * k); l.position.set(x, 3.4 * k, z); l.castShadow = true; s.add(l); };
    for (let x = -66; x <= 66; x += 11) { tree(x + 3, -13, 1); tree(x - 2, -35, 1.1); }
    for (const [x, z, k] of [[17, 4, 1.1], [21, -6, 1.3], [-20, -8, 0.9], [24, 9, 1]]) tree(x, z, k);
    // 멀리 도시: 알록달록 아파트 · 빌딩 (창문 무늬)
    const winT = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fb7cc'; for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 16) g.fillRect(x, y, 9, 9); });
    winT.wrapS = winT.wrapT = THREE.RepeatWrapping;
    const cols = [0xf4efe6, 0xe9e1d3, 0xdfe7ee, 0xf2e2d0, 0xd9e5f0, 0xefe9f5];
    for (let i = 0; i < 26; i++) { if (i % 5 === 2) continue;
      const x = -190 + i * 15 + Math.sin(i * 3.1) * 4, h = 16 + ((i * 37) % 23) * 1.9, w = 9 + (i % 3) * 3, z = -120 - (i % 4) * 12;
      const t = winT.clone(); t.needsUpdate = true; t.repeat.set(w / 3, h / 3);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], map: t, roughness: 0.9 }));
      b.position.set(x, h / 2, z); s.add(b);
    }
    // 회전 무대: 짙은 아스팔트 원판 + 노란 테 + 흰 주차 선
    this.turn = new THREE.Group(); s.add(this.turn);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.7, 0.22, 96), std(0x3e444c, 0.85));
    disc.position.y = 0.11; disc.receiveShadow = true; this.turn.add(disc);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(9.55, 0.09, 8, 128), new THREE.MeshStandardMaterial({ color: 0xf2c418, roughness: 0.5 }));
    edge.rotation.x = Math.PI / 2; edge.position.y = 0.22; s.add(edge);
    for (const x of [-3.2, 3.2]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 13), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.23, 0); this.turn.add(l); }
    this.cars = [];
    this.featSpec = BY_ID.hb_super_low;
    this.t = 0;
  }
  // 가운데 회전 무대: 지금 고른 내 차
  setFeatured(own) {
    let spec = BY_ID[own.id]; if (!spec) return;
    // 첫 화면에는 버스가 주인공: 지금 차가 버스가 아니면 기본 시내버스
    if (spec.type !== 'bus') { spec = BY_ID.hb_super_low || spec; own = { id: spec.id, color: '#ffffff', wheel: 'std', plate: '광주70자 1234', livery: 'blue', company: '다솜운수' }; }
    if (this.feat) this.turn.remove(this.feat.group);
    this.feat = buildVehicle(spec, { color: own.color, wheel: own.wheel, plate: own.plate, livery: own.livery, company: own.company, route: spec.type === 'bus' ? '금남55' : undefined, dest: '문화전당 ↔ 영산강', routeColor: '#2a63d4' });
    if (this.feat.setInner) this.feat.setInner('어서 오세요 · 버스로');
    if (this.feat.setRoute) this.feat.setRoute('01', '광천터미널 ↔ 금남로');
    this.feat.group.position.y = 0.25;
    this.feat.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.turn.add(this.feat.group);
    // 🌑 차 밑 부드러운 그림자 (태블릿은 진짜 그림자가 꺼져 있어서 차가 떠 보였어요)
    if (!this.blobTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.shadowColor = '#000'; g.shadowBlur = 9; g.fillStyle = '#000'; g.fillRect(14, 14, 36, 100); g.fillRect(14, 14, 36, 100); this.blobTex = new THREE.CanvasTexture(c); }
    if (this.blob) this.turn.remove(this.blob);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(spec.wid * 1.95, spec.len * 1.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false, opacity: 0.6 }));
    this.blob.position.y = 0.245; this.turn.add(this.blob);
    this.featSpec = spec;
    try { const n = document.getElementById('t4-veh-name'); if (n) { n.textContent = spec.name; document.getElementById('t4-veh-sub').textContent = spec.cls || ''; } } catch (e) { /* 무시 */ }
  }
  setAvatar(opts) { this.avatarOpts = opts; } // 첫 화면은 버스만 (사람 모형은 캐릭터 화면에서)
  placeAvatar() {
    if (!this.avatar) return;
    const s = this.featSpec;
    this.avatar.position.set(-(Math.max(s.len / 2, 2.6) + 1.2) * 0.75, 0.25, Math.max(s.len / 2, 2.6) * 0.75 + 1);
    this.avatar.rotation.y = 0.6;
  }
  update(dt) {
    this.t += dt;
    this.turn.rotation.y += dt * 0.08;
    const cam = this.cam, W0 = innerWidth, H0 = innerHeight;
    if (cam.aspect !== W0 / H0 || this.vw !== W0 || this.vh !== H0) { cam.aspect = W0 / H0; this.vw = W0; this.vh = H0; const off = W0 > 760 ? -Math.min(W0 * 0.2, 280) : 0; cam.setViewOffset(W0, H0, off, H0 > 500 ? -H0 * 0.03 : 0, W0, H0); cam.updateProjectionMatrix(); }
    const s = this.featSpec, L = Math.max(4.5, s.len), d = L * 1.45 + 8;
    const a = 0.55 + Math.sin(this.t * 0.05) * 0.12;
    cam.position.set(Math.sin(a) * d, s.hei * 0.9 + 3.2, Math.cos(a) * d);
    cam.lookAt(0, s.hei * 0.4, 0);
  }
}
