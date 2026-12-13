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
    // 밝고 깔끔한 버스 차고: 밝은 콘크리트 바닥 · 흰 벽 · 파란 띠 · 낮은 회전 무대 (형광 · LED 없음)
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0xdce6f0);
    s.fog = new THREE.Fog(0xdce6f0, 40, 120);
    this.cam = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.3, 300);
    s.add(new THREE.HemisphereLight(0xffffff, 0xb9c2cc, 1.25));
    const key = new THREE.DirectionalLight(0xfff6ea, 2.1);
    key.position.set(14, 26, 18); key.castShadow = true;
    const mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;
    key.shadow.mapSize.set(mob ? 1024 : 2048, mob ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
    key.shadow.bias = -0.0005; key.shadow.radius = 4;
    key.shadow.camera.updateProjectionMatrix();
    s.add(key);
    const fill = new THREE.DirectionalLight(0xdbe8ff, 0.7); fill.position.set(-16, 10, 6); s.add(fill);
    // 바닥: 밝은 콘크리트 + 흰 주차 칸 선
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xbfc8d1, roughness: 0.92, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    const lineM = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });
    for (const x of [-22, -14, 14, 22]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 16), lineM); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.012, -8); s.add(l); }
    // 회전 무대: 낮은 밝은 원판 + 얇은 회색 테
    this.turn = new THREE.Group(); s.add(this.turn);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.6, 0.16, 96), new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.55 }));
    disc.position.y = 0.08; disc.receiveShadow = true; this.turn.add(disc);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.05, 6, 128), new THREE.MeshStandardMaterial({ color: 0xa9b3bd, roughness: 0.5 }));
    edge.rotation.x = Math.PI / 2; edge.position.y = 0.16; s.add(edge);
    // 뒤 벽: 흰 벽 + 파란 띠 + 큰 창 (밖은 하늘)
    const wallM = new THREE.MeshStandardMaterial({ color: 0xf3f5f7, roughness: 0.95 });
    const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; s.add(o); return o; };
    box(120, 26, 1, 0, 13, -30, wallM);
    box(120, 0.9, 0.2, 0, 2.2, -29.4, new THREE.MeshStandardMaterial({ color: 0x1f6feb, roughness: 0.5 }));
    const glass = new THREE.MeshBasicMaterial({ color: 0xa9cdee });
    for (let x = -42; x <= 42; x += 12) box(10, 7, 0.1, x, 9, -29.45, glass);
    const frameM = new THREE.MeshStandardMaterial({ color: 0x8e99a4, roughness: 0.6 });
    for (let x = -48; x <= 48; x += 12) box(0.5, 9, 0.3, x, 9, -29.3, frameM);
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
