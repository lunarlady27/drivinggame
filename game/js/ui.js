import * as THREE from 'three';
import { REAL, OPT_REAL } from './realcars.js';
import { drawCityMap, mapView, cityBox } from './mapdraw.js';
import { SUBWAY, nextArrivals } from './subway.js';
import { CUSTOM_BODIES, customCarSpec, customSpecOf, CC, CC_KEYS, CC_DEF, ccGet, ccHpRange, DISTRICTS, BRANDS, ALL, BY_ID, PAINTS, WHEELS, LIVERIES, LIVERY_BY_ID, COMPANIES, COMPANY_INFO, ROUTES, ROUTE_COLORS, BUS_TYPES, OPTIONS, OPT_BY_ID, trimStd, PT_NAME, optFits, optPrice, optName, SEATS, SEAT_BY_ID, SEAT_COLORS, seatChoices, seatColors, seatPrice, ptPerf , designSpec, designPrice, BODY_STYLES, BODY_POWER, BODY_FLOOR } from './data.js';
import { huTheme, huName } from './headunit.js';
import { S, save, newOwned, ownedBy, hasOpt, trimName, exportCode, importCode, cloudStatus } from './state.js';
import { buildVehicle, buildAvatar, AVATAR_OPTS, BUS_CLUSTERS, CL_OPTS } from './models.js';
import { ensureQuests, timeLeft } from './quests.js';
import { won, clamp } from './util.js';
import { carcoSync, carcoRate, carcoProfit, carcoStars, carcoReview, carcoTrend, carcoGrow, carcoAd, starStr, SHOPS, SHOP_N, ADS } from './carco.js';
import { customEngineProfile } from './enginesynth.js';
import { MODES } from './missions.js';
import { padPanel } from './gamepad.js';
import { HB_PLANS } from './jobs.js';
import { VehicleSim } from './physics.js';
import { renderStampBook, stampCount, STAMPS } from './stamps.js';
import { FB, fbConfigured, fbInit, signIn, signUp, signOut, setNick, isAdmin, deviceAdmin, deviceAdminOn, deviceAdminOff } from './firebase.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEATHER_LIST } from './env.js';
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let app = null;
let current = 'title';

// ===== 3D 미리보기 =====
class Preview {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'preview-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.__noWarp = true; // 차 구경 화면: 땅 높낮이 없음
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene(); this.scene.userData.noWarp = true; // 땅 높낮이는 운전하는 세상에만
    this.env = new THREE.PMREMGenerator(this.renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xdde8ff, 0x445566, 1.1));
    const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(6, 10, 8); d.castShadow = true;
    d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 }); d.shadow.camera.updateProjectionMatrix();
    this.scene.add(d);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(8.8, 9, 64), new THREE.MeshBasicMaterial({ color: 0x36d1c4 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; this.scene.add(ring);
    this.yaw = 0.7; this.pitch = 0.25; this.auto = true; this.obj = null; this.running = false;
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; this.auto = false; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (!drag) return; this.yaw -= (e.clientX - drag.x) * 0.01; this.pitch = clamp(this.pitch + (e.clientY - drag.y) * 0.005, 0.02, 0.9); drag = { x: e.clientX, y: e.clientY }; });
    this.canvas.addEventListener('pointerup', () => { drag = null; });
  }
  mount(el) { el.appendChild(this.canvas); this.resize(); this.start(); }
  resize() { const r = this.canvas.parentElement?.getBoundingClientRect(); if (!r || !r.width) return; this.renderer.setSize(r.width, r.height, false); this.camera.aspect = r.width / r.height; this.camera.updateProjectionMatrix(); }
  show(spec, opts) {
    if (this.obj) {
      this.scene.remove(this.obj.group);
      this.obj.group.traverse((o) => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    }
    this.obj = buildVehicle(spec, { ...opts });
    // 다른 렌더러용 반사맵으로 재질 복제
    this.obj.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material && o.material.envMap) { o.material = o.material.clone(); o.material.envMap = this.env; } } });
    this.scene.add(this.obj.group);
    this.dist = Math.max(spec.len * 1.15, 4) + 3;
    this.spec = spec;
    if (this.av) this.scene.remove(this.av);
    this.av = buildAvatar(S.avatar);
    this.av.position.set(-(spec.wid / 2 + 1.1), 0, spec.len * 0.18); this.av.rotation.y = -0.5;
    this.scene.add(this.av);
  }
  showAvatar(opts) {
    if (this.obj) { this.scene.remove(this.obj.group); this.obj = null; }
    if (this.av) this.scene.remove(this.av);
    this.av = buildAvatar(opts); this.scene.add(this.av);
    this.obj = { group: new THREE.Group() }; this.scene.add(this.obj.group);
    this.spec = { hei: 1.9, len: 0.6 }; this.dist = 4.2;
  }
  start() { if (this.running) return; this.running = true; const loop = () => { if (!this.running) return; requestAnimationFrame(loop); this.render(); }; loop(); }
  stop() { this.running = false; }
  render() {
    if (!this.obj) return;
    this.resize();
    // 계기판 바늘 · 화면 (미리보기에서도 움직이게)
    const o = this.obj;
    if (o.dash && o.dash.draw) { this.dT = (this.dT || 0) + 1; if (this.dT % 4 === 0) { const t = performance.now() / 1000, k = (Math.sin(t * 0.6) + 1) / 2; try { o.dash.draw({ kmh: 8 + k * 42, rpm: 700 + k * 1500, power: 0.2 + k * 0.5, gear: 'D', fuel: 78, lights: false, hour: S.world ? S.world.hour : 12, limit: 50 }); } catch (e) { /* 무시 */ } } }
    const v = this.view || 'orbit';
    if (v !== 'orbit' && o.dashMesh) {
      // 운전석 · 실내 · 계기판 가까이 (버스 안)
      if (!this.inL) { this.inL = new THREE.PointLight(0xffffff, 3, 16, 1.2); this.scene.add(this.inL); }
      this.inL.visible = true;
      const d = o.dashMesh.position, L2 = this.spec.len / 2, fl = o.floorAt ? o.floorAt(0) : 0.4;
      if (o.steeringWheel && o.steeringWheel.parent) o.steeringWheel.parent.visible = v !== 'cluster'; // 계기판을 볼 땐 운전대가 가리지 않게
      if (v === 'driver') { this.camera.position.set(d.x, d.y + 0.52, d.z - 1.05); this.camera.lookAt(d.x - 0.2, d.y - 0.1, d.z + 3); this.camera.fov = 72; }
      else if (v === 'cluster') { const asp = Math.max(0.5, this.camera.aspect || 1); this.camera.position.set(d.x, d.y + 0.5, d.z - 0.4); this.camera.lookAt(d.x, d.y - 0.02, d.z); this.camera.fov = Math.min(88, Math.max(50, 2 * Math.atan(Math.tan(Math.atan(0.42 / 0.6)) / asp) * 180 / Math.PI)); }
      else { this.camera.position.set(-0.3, fl + 1.65, -L2 + 1.3); this.camera.lookAt(0, fl + 1.1, L2); this.camera.fov = 72; }
      this.inL.position.copy(this.camera.position); this.inL.position.y += 0.2;
      this.camera.updateProjectionMatrix();
      if (this.av) this.av.visible = false;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.inL) this.inL.visible = false;
    if (this.av) this.av.visible = true;
    if (this.camera.fov !== 32) { this.camera.fov = 32; this.camera.updateProjectionMatrix(); }
    if (this.auto) this.yaw += 0.004;
    const h = this.spec ? this.spec.hei * 0.5 : 0.7;
    const need = this.spec && this.spec.len > 6 ? (this.spec.len * 0.6) / (Math.tan((16 * Math.PI) / 180) * Math.min(1.7, Math.max(0.6, this.camera.aspect))) : 0; // 좁은 화면에서도 버스가 다 보이게
    const dist = Math.max(this.dist, need);
    this.camera.position.set(Math.sin(this.yaw) * dist * Math.cos(this.pitch), h + Math.sin(this.pitch) * dist, Math.cos(this.yaw) * dist * Math.cos(this.pitch));
    this.camera.lookAt(0, h * 0.8, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
let preview = null;

// ===== 공통 =====
export function show(id) {
  current = id;
  $$('.screen').forEach((s) => s.classList.toggle('show', s.id === 's-' + id));
  if (preview && !['shop', 'garage', 'busgarage', 'char', 'busbuild', 'carco'].includes(id)) preview.stop();
  if (preview && id !== 'busbuild') { preview.view = 'orbit'; }
  const fn = RENDER[id]; if (fn) fn();
}
export const currentScreen = () => current;
export function hideAll() { $$('.screen').forEach((s) => s.classList.remove('show')); current = null; if (preview) preview.stop(); }

export function modal(html, buttons = [{ label: '확인', primary: true }]) {
  return new Promise((res) => {
    const m = $('#modal');
    m.innerHTML = `<div class="modal-card">${html}<div class="modal-btns">${buttons.map((b, i) => `<button data-i="${i}" class="${b.primary ? 'primary' : ''}">${b.label}</button>`).join('')}</div></div>`;
    m.classList.remove('hidden');
    $$('button[data-i]', m).forEach((b) => b.onclick = () => { m.classList.add('hidden'); res(Number(b.dataset.i)); });
  });
}
export const confirmBox = (html) => modal(html, [{ label: '취소' }, { label: '확인', primary: true }]).then((i) => i === 1);

function specBars(spec, own, ti = own ? own.trim : 0) {
  if (spec.trims && spec.trims[ti || 0]) spec = { ...spec, acc: ptPerf(spec, ti || 0).acc }; // 고른 엔진 기준 가속
  const t = own?.tune || { engine: 0, brake: 0, handling: 0 };
  const vmax = spec.vmax * (1 + 0.03 * t.engine);
  const acc = spec.acc / (1 + 0.08 * t.engine);
  const brake = (spec.type === 'bus' ? 5 : 8.6) * (1 + 0.1 * t.brake);
  const bar = (label, v, txt) => `<div class="bar"><span>${label}</span><i><b style="width:${Math.round(clamp(v, 0.04, 1) * 100)}%"></b></i><em>${txt}</em></div>`;
  return `<div class="bars">
    ${bar('최고속도', vmax / 300, Math.round(vmax) + ' km/h')}
    ${bar('가속력', (20 - acc) / 18, '0→100 ' + acc.toFixed(1) + '초')}
    ${bar('제동력', brake / 10, '100→0 ' + Math.round((27.8 * 27.8) / (2 * brake)) + 'm')}
    ${bar('회전', (12 - spec.turnR) / 8, '회전반경 ' + spec.turnR + 'm')}
    ${bar('무게', spec.mass / 13000, spec.mass.toLocaleString() + ' kg')}
    ${bar('크기', spec.len / 12.5, `${spec.len}×${spec.wid}×${spec.hei}m`)}
  </div>`;
}
const brandName = (id) => BRANDS.find((b) => b.id === id)?.name || id;
const vehTitle = (spec) => `${brandName(spec.brand)} ${spec.name}`;
function refreshMoney() { const inf = isAdmin() && !(S.gm && S.gm.unlimited === false) && !(S.story && S.story.on && S.gm && S.gm.storyInf === false); if (inf && S.money < 1e12) S.money = 1e13; $$('.money-now').forEach((e) => (e.textContent = inf ? '♾️ 무제한' : won(S.money))); }

// ===================== 🛠️ 버스 만들기 =====================
// 차종 → 외관(도색 · 행선판) → 계기판 → 운전석 → 실내(좌석 · 기둥 · 손잡이 · 바닥 · 천장 · 조명) → 마무리(이름 · 번호판 · 회사)
const BB_SEAT = [['파랑', '#3a56a0'], ['남색', '#26346a'], ['빨강', '#a8323a'], ['초록', '#2f7a4e'], ['회색', '#6b7078'], ['주황', '#d96a2a'], ['보라', '#6a4a9a'], ['하늘', '#4a9ad0'], ['갈색 가죽', '#6b4a35'], ['검정', '#222428'], ['분홍', '#d86a92'], ['연두', '#7fb04a']];
const BB_POLE = [['노랑', '#f2c21a'], ['주황', '#ff7a1a'], ['파랑', '#1f5fe0'], ['초록', '#2fa35a'], ['은색', '#c8ccd0'], ['빨강', '#d8383a'], ['하늘', '#3ab0e8']];
const BB_HANDLE = [['흰색', '#e9ecef'], ['노랑', '#f2c21a'], ['주황', '#ff8a1a'], ['연두', '#8ad04a'], ['하늘', '#5ab0ff'], ['분홍', '#ff8ab0']];
const BB_STRAP = [['검정', '#23262b'], ['회색', '#6b7078'], ['남색', '#26346a'], ['빨강', '#8a2a2a']];
const BB_FLOOR = [['회색', '#4a4f57'], ['진회색', '#2f3236'], ['나무무늬', '#8a6a48'], ['파랑', '#34507a'], ['초록', '#3f6a4f'], ['베이지', '#b8aa90']];
const BB_CEIL = [['흰색', '#d9dcdf'], ['크림', '#e8dfc8'], ['회색', '#9aa0a6'], ['하늘', '#cfe4f2']];
const BB_LIGHT = [['흰 LED', '#f4f8ff'], ['따뜻한 빛', '#ffd9a0'], ['하늘빛', '#bfe8ff'], ['보라 무드등', '#d0b8ff'], ['초록 무드등', '#b8ffd0']];
const BB_DASH = [['검정', '#2b2c30'], ['진회색', '#4a4d52'], ['베이지', '#b8ab92'], ['남색', '#26324a'], ['갈색', '#5a4232'], ['흰색', '#d8d8d4']];
const BB_DSEAT = [['검정', '#30343c'], ['갈색 가죽', '#6b4a35'], ['회색', '#7d8085'], ['남색', '#27324a'], ['빨강', '#7f2f26'], ['베이지', '#cdb894']];
const BB_WHEEL = [['검정', '#1e1f22'], ['갈색 가죽', '#5a3a24'], ['회색', '#6b7078'], ['빨강', '#8a2020'], ['남색', '#22304a']];
const BB_ACC = [['주황', '#ff5a1a'], ['빨강', '#ff3a2a'], ['흰색', '#ffffff'], ['노랑', '#ffd23a'], ['하늘', '#36d1ff'], ['민트', '#2ee0b8'], ['연두', '#9cff4a'], ['분홍', '#ff6ab0']];
const BB_LED = [['주황 (기본)', '#ffb21a'], ['흰색', '#f4f4f4'], ['초록', '#4dff7a'], ['하늘', '#5ad0ff'], ['빨강', '#ff4d3d'], ['노랑', '#ffe14d']];
const BB_STEPS = [['base', '① 차종'], ['ext', '② 외관'], ['cluster', '③ 계기판'], ['cab', '④ 운전석'], ['inside', '⑤ 실내'], ['finish', '⑥ 마무리']];
let BB = null; // 만드는 중인 버스
let bbStep = 'base';
function bbStart(uid) {
  const own = uid != null ? ownedBy(uid) : null;
  const buses = ALL.filter((v) => v.type === 'bus');
  BB = own && BY_ID[own.id] && BY_ID[own.id].type === 'bus'
    ? { uid: own.uid, base: own.id, livery: own.livery, plate: own.plate, company: own.company, name: own.nick || '', cfg: JSON.parse(JSON.stringify(own.busCfg || {})) }
    : { uid: null, base: buses[0].id, livery: buses[0].livery || 'teal', plate: randomBusPlate(), company: COMPANIES[0], name: '', cfg: {} };
  bbStep = own ? 'ext' : 'base';
}
function randomBusPlate() { return `${70 + Math.floor(Math.random() * 9)}${'바사아자'[Math.floor(Math.random() * 4)]} ${1000 + Math.floor(Math.random() * 9000)}`; }
function bbPreview(keepView) {
  const spec = BB.cfg.body ? designSpec(BY_ID[BB.base], BB.cfg.body) : BY_ID[BB.base];
  if (!preview) preview = new Preview();
  preview.mount($('#bb-pv'));
  const cfg = { ...BB.cfg }; if (cfg.livOn === false) delete cfg.liv;
  preview.show(spec, { livery: BB.livery, plate: BB.plate, company: BB.company, route: BB.name ? BB.name.slice(0, 6) : '000', dest: '빛고을 차고지 ↔ 내가 만든 버스', routeColor: '#22bfb0', busCfg: cfg });
  if (!keepView) preview.view = bbStep === 'cluster' ? 'cluster' : bbStep === 'cab' ? 'driver' : bbStep === 'inside' ? 'cabin' : 'orbit';
  $$('[data-pvv]').forEach((b) => b.classList.toggle('sel', b.dataset.pvv === preview.view));
}
function renderBusBuild() {
  if (!BB) bbStart(null);
  const root = $('#s-busbuild .bb');
  const spec = BY_ID[BB.base], C = BB.cfg;
  const sw = (list, key, cur, extra = '') => `<div class="bb-sw">${list.map(([n, h]) => `<button class="${(cur || '').toLowerCase() === h.toLowerCase() ? 'sel' : ''}" data-k="${key}" data-v="${h}" title="${n}" ${extra}><i style="background:${h}"></i><small>${n}</small></button>`).join('')}</div>`;
  const opt = (list, key, cur) => `<div class="bb-opt">${list.map(([v, n, d]) => `<button class="${String(cur) === String(v) ? 'sel' : ''}" data-k="${key}" data-v="${v}"><b>${n}</b>${d ? `<small>${d}</small>` : ''}</button>`).join('')}</div>`;
  let body = '';
  if (bbStep === 'base') {
    const D = C.body;
    const sl = (k, lab, min, max, step, v, unit) => `<label class="bb-sl"><span>${lab} <b>${(+v).toFixed(step < 1 ? 2 : 0)}${unit}</b></span><input type="range" data-bd="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
    const tabs = `<div class="tabs bb-mode"><button class="${D ? '' : 'sel'}" data-bmode="model">🚌 있는 차종에서 고르기</button><button class="${D ? 'sel' : ''}" data-bmode="design">✏️ 처음부터 설계하기</button></div>`;
    if (D) {
      const sp0 = designSpec(BY_ID[BB.base], D);
      body = `${tabs}<h3>앞모양</h3>${opt(BODY_STYLES.map(([v, n]) => [v, n, '']), 'bd.style', D.style || 'hb')}
        <h3>크기</h3>${sl('len', '길이', D.style === 'country' ? 6.5 : 8.5, D.style === 'country' ? 9 : 13, 0.1, sp0.len, 'm')}${sl('wid', '너비', 2.0, 2.55, 0.01, sp0.wid, 'm')}${D.dd ? '' : sl('hei', '높이', 2.6, 3.6, 0.01, sp0.hei, 'm')}
        <h3>바닥</h3>${opt(BODY_FLOOR.map(([v, n]) => [v, n, '']), 'bd.floor', D.floor || 'low')}
        <h3>동력</h3>${opt(BODY_POWER, 'bd.power', D.power || 'diesel')}
        <h3>2층 버스</h3>${opt([['0', '아니요', ''], ['1', '2층 버스로', '높이 4m']], 'bd.dd', D.dd ? '1' : '0')}
        <div class="bb-sum"><b>설계도</b><small>길이 ${sp0.len.toFixed(1)}m · 너비 ${sp0.wid.toFixed(2)}m · 높이 ${sp0.hei.toFixed(2)}m · 축간 ${sp0.wb.toFixed(2)}m · ${(sp0.mass / 1000).toFixed(1)}톤 · ${sp0.hp}마력 · 최고 ${sp0.vmax}km/h</small><em>만드는 값 ${won(designPrice(D))}</em></div>`;
    } else body = `${tabs}<h3>어떤 버스로 만들까요?</h3><div class="bb-models">${ALL.filter((v) => v.type === 'bus').map((v) => `<button class="${BB.base === v.id ? 'sel' : ''}" data-base="${v.id}"><b>${vehTitle(v)}</b><small>${v.cls} · ${v.len}m${v.low ? ' · 저상' : ''}${v.ev ? ' · 전기' : ''}</small><em>${won(v.price)}</em></button>`).join('')}</div>`;
  } else if (bbStep === 'ext') {
    const L = C.liv || { top: '#22bfb0', mid: '#ffffff', low: '#22bfb0', text: '#0e7a70' };
    body = `<h3>🎨 도색</h3><div class="opts bb-liv">${LIVERIES.map((l) => `<button class="${!C.liv && BB.livery === l.id ? 'sel' : ''}" data-liv="${l.id}"><i class="chip" style="background:linear-gradient(${l.top} 50%, ${l.mid} 50%)"></i><b>${l.name}</b></button>`).join('')}<button class="${C.liv ? 'sel' : ''}" data-liv="custom"><i class="chip" style="background:linear-gradient(${L.top} 33%, ${L.mid} 33% 66%, ${L.low} 66%)"></i><b>✏️ 내 마음대로 도색</b></button></div>
      ${C.liv ? `<div class="bb-cols"><label>지붕 · 위 <input type="color" data-lc="top" value="${L.top}"></label><label>가운데 띠 <input type="color" data-lc="mid" value="${L.mid}"></label><label>아래 <input type="color" data-lc="low" value="${L.low}"></label><label>글자 <input type="color" data-lc="text" value="${L.text}"></label></div>` : ''}
      <h3>🔤 행선판 LED 글자 색</h3>${sw(BB_LED, 'led', C.led || '#ffb21a')}`;
  } else if (bbStep === 'cluster') {
    const CC = C.cluster || {}, small = (list, key, cur, def) => `<div class="bb-opt sm">${list.map(([v, n]) => `<button class="${String(cur ?? def) === String(v) ? 'sel' : ''}" data-k="cl.${key}" data-v="${v}"><b>${n}</b></button>`).join('')}</div>`;
    body = `<h3>🧩 계기판 만들기 — ① 배치</h3>${opt(CL_OPTS.layout, 'cl.layout', CC.layout || 'twin')}
      <h3>② 눈금 모양 · ③ 바늘 · ④ 눈금 표시</h3>${small(CL_OPTS.sweep, 'sweep', CC.sweep, 'round')}${small(CL_OPTS.needle, 'needle', CC.needle, 'point')}${small(CL_OPTS.ticks, 'ticks', CC.ticks, 'line')}
      <h3>⑤ 색 테마 (${BUS_CLUSTERS.length}가지)</h3>${opt(BUS_CLUSTERS.map((c) => [c.id, c.name, c.d]), 'cl.style', CC.style || 'analog')}
      <h3>바늘 · 막대 색</h3>${sw(BB_ACC, 'cl.accent', CC.accent || '')}
      <h3>표시 방식</h3>${small(CL_OPTS.mode, 'mode', CC.mode, '')}${small(CL_OPTS.big, 'big', CC.big, '')}
      <h3>속도계 끝 숫자</h3>${small(CL_OPTS.max, 'max', CC.max, 120)}
      <h3>글씨</h3>${small(CL_OPTS.font, 'font', CC.font, 'norm')}
      <h3>가운데 화면 색</h3>${small(CL_OPTS.lcd, 'lcd', CC.lcd, '')}
      <h3>공기압계 · 빛 번짐</h3>${small(CL_OPTS.air, 'air', CC.air, 1)}${small(CL_OPTS.glow, 'glow', CC.glow, '')}
      <h3>🎨 직접 색 고르기</h3><div class="bb-cols">${[['face', '판', '#101113'], ['rim', '테두리', '#8d959c'], ['tick', '눈금 · 숫자', '#f2f2ee'], ['house', '바탕', '#1d1f22'], ['accent', '바늘', '#ff5a1a'], ['lcdbg', '화면', '#050607'], ['lcdfg', '화면 글씨', '#ffffff']].map(([k, n, d]) => `<label>${n} <input type="color" data-cc="${k}" value="${CC[k] || d}"></label>`).join('')}<button id="bb-ccreset">색 처음대로</button></div>
      <h3>계기판 갓</h3>${opt([['arch', '둥근 갓', '요즘 버스'], ['box', '각진 상자', '예전 버스'], ['none', '갓 없음', '앞이 넓게']], 'hood', C.hood || 'arch')}`;
  } else if (bbStep === 'cab') {
    const sp1 = C.body ? designSpec(spec, C.body) : spec;
    body = `<h3>⚙️ 변속기 (기어)</h3>${sp1.ev ? '<p class="muted">전기 · 수소 버스는 기어가 없어요 (모터가 바로 굴려요)</p>' : opt([['', '차종 그대로', sp1.manual ? '수동 ' + sp1.manual + '단' : '자동'], ['auto', '자동', 'P · R · N · D'], ['m5', '수동 5단', '클러치 + 기어 막대'], ['m6', '수동 6단', '고속도로용 6단']], 'gear', C.gear || '')}
      <h3>🪑 운전석 의자</h3>${sw(BB_DSEAT, 'dseat', C.dseat || '#30343c')}
      <h3>🛞 운전대 색</h3>${sw(BB_WHEEL, 'wheelc', C.wheelc || '#1e1f22')}
      <h3>운전대 살</h3>${opt([[4, '4살', '기본'], [3, '3살', ''], [2, '2살', '클래식']], 'spokes', C.spokes || 4)}
      <h3>대시보드 색</h3>${sw(BB_DASH, 'dash', C.dash || '#2b2c30')}
      <h3>운전석 보호 칸막이</h3>${opt([['on', '있음', '유리 칸막이'], ['off', '없음', '']], 'part', C.part === false ? 'off' : 'on')}`;
  } else if (bbStep === 'inside') {
    body = `<h3>💺 손님 좌석</h3>${sw(BB_SEAT, 'seat', C.seat || '#3a56a0')}
      <h3>좌석 배치</h3>${opt([['std', '기본', ''], ['more', '좌석 많이', '앉아서 가는 손님 ↑'], ['less', '서서 가는 공간 넓게', '출퇴근용 · 정원 ↑']], 'layout', C.layout || 'std')}
      <h3>교통약자석 · 임산부 배려석</h3>${opt([['on', '색 다르게', '주황 · 분홍'], ['off', '같은 색', '']], 'prio', C.prio === false ? 'off' : 'on')}
      <h3>🟨 기둥 · 봉</h3>${sw(BB_POLE, 'pole', C.pole || '#1f5fe0')}
      <h3>손잡이</h3>${sw(BB_HANDLE, 'handle', C.handle || '#e9ecef')}<h3>손잡이 끈</h3>${sw(BB_STRAP, 'strap', C.strap || '#23262b')}
      <h3>바닥</h3>${sw(BB_FLOOR, 'floor', C.floor || '#4a4f57')}<h3>천장</h3>${sw(BB_CEIL, 'ceil', C.ceil || '#d9dcdf')}
      <h3>💡 실내등</h3>${sw(BB_LIGHT, 'light', C.light || '#f4f8ff')}`;
  } else {
    const cost = BB.uid != null ? 0 : C.body ? designPrice(C.body) : spec.price;
    body = `<h3>✍️ 마무리</h3><div class="form"><label>버스 이름 (행선판에 나와요) <input id="bb-name" maxlength="12" value="${esc(BB.name)}" placeholder="예: 우리집 버스"></label>
      <label>번호판 <span class="row"><input id="bb-plate" maxlength="10" value="${esc(BB.plate)}"><button id="bb-prand">무작위</button></span></label>
      <label>버스 회사 <select id="bb-co">${(app.companyNames ? app.companyNames() : COMPANIES).map((c) => `<option ${BB.company === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
      <div class="bb-sum"><b>${C.body ? '✏️ 내가 설계한 버스' : vehTitle(spec)}</b><small>${C.body ? '처음부터 설계' : spec.cls} · ${(C.body ? designSpec(spec, C.body).len : spec.len).toFixed(1)}m · 정원 약 ${Math.round(Math.max(12, (spec.len - 3) * 2.8) * (C.layout === 'more' ? 1.15 : C.layout === 'less' ? 0.75 : 1))}석</small></div>
      <div class="dt-btns"><button class="primary big" id="bb-save">${BB.uid != null ? '💾 저장하기 (무료)' : `🚌 이 버스 만들기 · ${won(cost)}`}</button>${BB.uid != null ? '<button id="bb-drive">이 버스로 운전하기</button>' : ''}${app.careerAdd ? `<button id="bb-co">🏢 내 회사 버스로 ${BB.uid != null ? '들여오기' : '만들기'}</button>` : ''}</div>
      <p class="muted">만든 버스는 버스 차고에 들어가요. 버스 운전 모드에서 '내꺼'로 골라 운행할 수 있어요. 나중에 버스 차고에서 언제든 다시 고칠 수 있어요(무료).</p>`;
  }
  root.innerHTML = `<div class="bb-pvwrap"><div class="pv" id="bb-pv"></div><div class="bb-views">${[['orbit', '🚌 밖'], ['driver', '🧑‍✈️ 운전석'], ['cabin', '💺 실내'], ['cluster', '📟 계기판']].map(([k, n]) => `<button data-pvv="${k}">${n}</button>`).join('')}</div></div>
    <div class="bb-side"><div class="tabs bb-steps">${BB_STEPS.map(([k, n]) => `<button class="${bbStep === k ? 'sel' : ''}" data-st="${k}">${n}</button>`).join('')}</div><div class="bb-body">${body}</div>
    <div class="bb-nav">${bbStep !== 'base' ? '<button id="bb-prev">← 이전</button>' : '<span></span>'}${bbStep !== 'finish' ? '<button class="primary" id="bb-next">다음 →</button>' : ''}</div></div>`;
  bbPreview(); refreshMoney();
  const rerender = (keep = true) => { const v = preview && preview.view; renderBusBuild(); if (keep && preview && v) { preview.view = v; $$('[data-pvv]').forEach((b) => b.classList.toggle('sel', b.dataset.pvv === v)); } };
  $$('[data-st]', root).forEach((b) => b.onclick = () => { bbStep = b.dataset.st; renderBusBuild(); });
  $$('[data-pvv]', root).forEach((b) => b.onclick = () => { preview.view = b.dataset.pvv; preview.auto = b.dataset.pvv === 'orbit'; $$('[data-pvv]', root).forEach((x) => x.classList.toggle('sel', x === b)); });
  const idx = BB_STEPS.findIndex((s2) => s2[0] === bbStep);
  if ($('#bb-prev')) $('#bb-prev').onclick = () => { bbStep = BB_STEPS[idx - 1][0]; renderBusBuild(); };
  if ($('#bb-next')) $('#bb-next').onclick = () => { bbStep = BB_STEPS[idx + 1][0]; renderBusBuild(); };
  $$('[data-bmode]', root).forEach((b) => b.onclick = () => { if (b.dataset.bmode === 'design') { const sp0 = BY_ID[BB.base]; BB.cfg.body = BB.cfg.body || { style: sp0.style, len: sp0.len, wid: sp0.wid, hei: sp0.hei, floor: sp0.coach ? 'coach' : sp0.low ? 'low' : 'high', power: sp0.h2 ? 'h2' : sp0.ev ? 'ev' : sp0.cng ? 'cng' : 'diesel', dd: !!sp0.dd }; } else delete BB.cfg.body; rerender(); });
  $$('[data-bd]', root).forEach((inp) => { inp.oninput = () => { BB.cfg.body = { ...BB.cfg.body, [inp.dataset.bd]: +inp.value }; inp.previousElementSibling.querySelector('b').textContent = (+inp.value).toFixed(inp.step < 1 ? 2 : 0) + 'm'; clearTimeout(bbPreview.t); bbPreview.t = setTimeout(() => bbPreview(true), 180); }; inp.onchange = () => rerender(); });
  $$('[data-base]', root).forEach((b) => b.onclick = () => { BB.base = b.dataset.base; if (!BB.cfg.liv) BB.livery = BY_ID[BB.base].livery || BB.livery; rerender(); });
  $$('[data-liv]', root).forEach((b) => b.onclick = () => { if (b.dataset.liv === 'custom') { const l = LIVERY_BY_ID[BB.livery] || LIVERIES[0]; BB.cfg.liv = BB.cfg.liv || { top: l.top, mid: l.mid, low: l.low, text: l.text }; } else { delete BB.cfg.liv; BB.livery = b.dataset.liv; } rerender(); });
  $$('[data-cc]', root).forEach((inp) => inp.oninput = () => { BB.cfg.cluster = { ...(BB.cfg.cluster || {}), [inp.dataset.cc]: inp.value }; clearTimeout(bbPreview.t); bbPreview.t = setTimeout(() => bbPreview(true), 150); });
  if ($('#bb-ccreset')) $('#bb-ccreset').onclick = () => { const c = { ...(BB.cfg.cluster || {}) }; for (const k of ['face', 'rim', 'tick', 'house', 'lcdbg', 'lcdfg']) delete c[k]; BB.cfg.cluster = c; rerender(); };
  $$('[data-lc]', root).forEach((inp) => inp.oninput = () => { BB.cfg.liv = { ...(BB.cfg.liv || {}), [inp.dataset.lc]: inp.value }; clearTimeout(bbPreview.t); bbPreview.t = setTimeout(() => bbPreview(true), 120); });
  $$('[data-k]', root).forEach((b) => b.onclick = () => {
    const k = b.dataset.k, v = b.dataset.v;
    if (k === 'gear') { if (v) BB.cfg.gear = v; else delete BB.cfg.gear; rerender(); return; }
    if (k.startsWith('bd.')) { const f = k.slice(3); BB.cfg.body = { ...BB.cfg.body, [f]: f === 'dd' ? v === '1' : v }; if (f === 'style') { BB.base = { hb: 'hb_super_low', nd: 'nd_low', km: 'km_low', country: 'hb_country' }[v] || BB.base; if (v === 'country') BB.cfg.body.len = Math.min(9, BB.cfg.body.len || 7.1); } }
    else if (k.startsWith('cl.')) BB.cfg.cluster = { ...(BB.cfg.cluster || {}), [k.slice(3)]: v };
    else if (k === 'part' || k === 'prio') BB.cfg[k] = v === 'on';
    else if (k === 'spokes') BB.cfg.spokes = Number(v);
    else BB.cfg[k] = v;
    rerender();
  });
  if ($('#bb-prand')) $('#bb-prand').onclick = () => { $('#bb-plate').value = randomBusPlate(); };
  const grab = () => { if ($('#bb-name')) { BB.name = $('#bb-name').value.trim(); BB.plate = $('#bb-plate').value.trim() || BB.plate; BB.company = $('#bb-co').value; } };
  if ($('#bb-name')) { $('#bb-name').onchange = () => { grab(); bbPreview(true); }; $('#bb-plate').onchange = () => { grab(); bbPreview(true); }; $('#bb-co').onchange = grab; }
  if ($('#bb-save')) $('#bb-save').onclick = async () => {
    grab();
    const spec2 = BY_ID[BB.base];
    const price2 = BB.cfg.body ? designPrice(BB.cfg.body) : spec2.price;
    if (BB.uid == null) {
      refreshMoney();
      if (S.money < price2) return modal(`<h3>돈이 부족해요</h3><p>이 버스를 만들려면 ${won(price2)}이 필요해요. (지금 ${won(S.money)})</p>`);
      if (!(await confirmBox(`<h3>🚌 ${esc(BB.name || vehTitle(spec2))}</h3><p>${won(price2)}에 만들까요?</p>`))) return;
      S.money -= price2;
      const o = newOwned(spec2.id, { livery: BB.livery, plate: BB.plate, company: BB.company, busCfg: JSON.parse(JSON.stringify(BB.cfg)), nick: BB.name, paid: price2 });
      S.owned.push(o); S.current = o.uid; BB.uid = o.uid;
      app.toast && app.toast(`🎉 내가 만든 버스 <b>${esc(BB.name || vehTitle(spec2))}</b>가 차고에 들어갔어요!`, 'good', 3500);
    } else {
      const o = ownedBy(BB.uid); if (!o) return;
      Object.assign(o, { id: spec2.id, livery: BB.livery, plate: BB.plate, company: BB.company, busCfg: JSON.parse(JSON.stringify(BB.cfg)), nick: BB.name });
      app.toast && app.toast('💾 버스를 저장했어요', 'good', 2000);
    }
    save(); app.onVehicleChanged?.(); refreshMoney(); renderBusBuild();
  };
  if ($('#bb-co')) $('#bb-co').onclick = () => { grab(); const r = app.careerAdd({ model: BB.base, busCfg: JSON.parse(JSON.stringify(BB.cfg)), name: BB.name, plate: BB.plate, price: BB.cfg.body ? designPrice(BB.cfg.body) : BY_ID[BB.base].price }); if (r) app.toast && app.toast(r, 'good', 3200); };
  if ($('#bb-drive')) $('#bb-drive').onclick = () => { S.current = BB.uid; save(); app.onVehicleChanged?.(); app.toast && app.toast('✔ 이 버스로 운전해요 (버스 운전 모드에서 ‘내꺼’를 고르세요)', 'info', 2500); };
}

// ===== 화면별 렌더 =====
const RENDER = {
  title() {
    const own = ownedBy(S.current); const spec = own && BY_ID[own.id];
    $('#t-money').textContent = won(S.money);
    $('#t-name').textContent = S.mp.name;
    { const e = $('#t3-stamp small'); if (e) e.textContent = `${stampCount()} / ${STAMPS.length} 모음`; }
    $('#t-acct').textContent = !fbConfigured() ? '' : FB.user ? '☁️' : '로그인';
    $('#t-acct').classList.toggle('in', !!FB.user);
    { const ad = isAdmin(); $$('#t3-admin, [data-go=admin]').forEach((e) => { e.style.display = ad ? '' : 'none'; }); }
    { const b = $('#t3-acct'); if (b) { b.style.display = fbConfigured() ? '' : 'none'; b.querySelector('b').textContent = FB.user ? `${FB.nick || FB.id} (로그인됨)` : deviceAdminOn() ? '👑 관리자 (이 기기)' : '로그인 · 회원가입'; if (!FB.user && deviceAdminOn()) b.style.display = ''; b.classList.toggle('in', !!FB.user); } }
    $('#t-car').textContent = spec ? vehTitle(spec) : '-';
    $('#t-kind').textContent = spec ? `${spec.cls} · ${S.owned.indexOf(own) + 1} / ${S.owned.length}대 보유` : '';
    $('#t-plate').textContent = own ? own.plate : '';
    const step = (d) => { const i = S.owned.indexOf(ownedBy(S.current)); const n = S.owned[(i + d + S.owned.length) % S.owned.length]; S.current = n.uid; save(); app.onVehicleChanged?.(); RENDER.title(); };
    $('#t-prev').onclick = () => step(-1); $('#t-next').onclick = () => step(1);
    $('#t-garage').onclick = () => show(spec && spec.type === 'bus' ? 'busgarage' : 'garage');
    const Q = ensureQuests(S); const left = Q.list.filter((q) => q.done && !q.claimed).length;
    $('#t-quest').textContent = left ? `보상 ${left}개 받기!` : `${timeLeft()} 남음`;
    // 환영 말풍선: 잠깐 보였다가 사라짐
    const bub = $('#t-bubble');
    if (bub && !RENDER._bubbled) { RENDER._bubbled = true; bub.classList.remove('gone'); setTimeout(() => bub.classList.add('gone'), 6000); }
    // 차 선택: 내가 가진 차 목록
    $('#t-pick').onclick = async () => {
      const html = `<h3>🚗 차 선택 <small class="muted">${S.owned.length}대 보유</small></h3><div class="pick-grid">${S.owned.map((o) => { const sp = BY_ID[o.id]; return `<button class="pick ${o.uid === S.current ? 'sel' : ''}" data-u="${o.uid}"><i style="background:${o.color}"></i><b>${esc(vehTitle(sp))}</b><small>${esc(sp.cls)} · ${esc(o.plate)}</small></button>`; }).join('')}</div>`;
      const m = $('#modal');
      m.innerHTML = `<div class="modal-card wide">${html}<div class="modal-btns"><button data-x="0">닫기</button><button data-x="shop" class="primary">자동차 상점</button></div></div>`;
      m.classList.remove('hidden');
      $$('.pick', m).forEach((b) => b.onclick = () => { S.current = Number(b.dataset.u); save(); app.onVehicleChanged?.(); m.classList.add('hidden'); RENDER.title(); });
      $('[data-x="0"]', m).onclick = () => m.classList.add('hidden');
      $('[data-x="shop"]', m).onclick = () => { m.classList.add('hidden'); show('shop'); };
    };
  },
  modes() {
    $('#modes-grid').innerHTML = MODES.filter((m) => !m.hide).map((m) => `<button class="mode-card" data-mode="${m.id}"><span class="mi">${m.icon}</span><b>${m.name}</b><small>${m.desc}</small><em>${m.veh === 'bus' ? '버스 필요 · 회사 버스 제공' : m.veh === 'car' ? '승용차' : '현재 차량 사용'}</em></button>`).join('');
    $$('#modes-grid .mode-card').forEach((b) => b.onclick = () => {
      const m = MODES.find((x) => x.id === b.dataset.mode);
      if (m.veh === 'bus') return busSetup(m.id);
      (app.startModeUI || app.startMode)(m.id, {});
    });
  },
  shop() { renderShop(); },
  garage() { renderGarage('car'); },
  busgarage() { renderGarage('bus'); },
  busbuild() { renderBusBuild(); },
  map() { renderMap(); },
  settings() { renderSettings(); },
  pause() { refreshMoney(); },
  exit() { save(); },
  mp() { renderMp(); },
  acct() { renderAcct(); },
  stamps() { renderStampBook($('#stamp-body'), { onGo: (st) => app.stampGo(st) }); },
  char() { renderChar(); },
  carco() { renderCarCo(); },
  quest() { renderQuest(); },
  help() {},
};

// ===== 버스 운행 준비 =====
export const openBusSetup = (m) => busSetup(typeof m === 'string' ? m : 'bus');
let busPick = { route: ROUTES[0].id, bus: 'company', type: 'all', city: 'gwangju' };
function busSetup(modeId) {
  current = 'bussetup';
  $$('.screen').forEach((s) => s.classList.toggle('show', s.id === 's-bussetup'));
  const mode = MODES.find((m) => m.id === modeId);
  $('#bs-title').textContent = modeId === 'bus' ? '버스 운행' : mode.name;
  const buses = S.owned.filter((o) => BY_ID[o.id] && BY_ID[o.id].type === 'bus');
  // 지도가 아직 준비 중이면(노선이 비어 있으면) 기본 노선 목록으로 — 빈 목록이면 오류가 났었음
  const routes0 = () => { const W = app.W; if (!app.ready) return []; const l = W && W.routes ? [...W.routes, ...(W.gjPending || []), ...(W.gjFar || []).filter((r) => !W.routes.some((x) => x.id === r.id)), ...(W.pendingRoutes || []).filter((r) => !W.routes.some((x) => x.id === r.id))] : []; return l.length ? l : ROUTES; };
  // 🏙️ 도시 고르기: 광주 + 다른 도시(그 도시 지도는 출발할 때 받아요)
  const cityOf = (x) => x.region || 'gwangju';
  const routesAll = () => { const l = routes0(); return modeId === 'realbus' ? l.filter((x) => x.real || x.region) : l; };
  const routes = () => { const l = routesAll().filter((x) => cityOf(x) === (busPick.city || 'gwangju')); return l.length ? l : routesAll().filter((x) => cityOf(x) === 'gwangju'); };
  const cities = () => { const cnt = {}; for (const x of routesAll()) cnt[cityOf(x)] = (cnt[cityOf(x)] || 0) + 1; const defs = (app.W && app.W.regionDefs) || []; return [['gwangju', '광주'], ...defs.map((d) => [d.id, d.name])].filter(([k]) => cnt[k]).map(([k, n]) => [k, n, cnt[k]]); };
  const coName = (r) => app.companyName ? app.companyName(r) : (COMPANY_INFO.find((c) => c.id === r.company) || COMPANY_INFO[0]).name;
  const noRoute = modeId === 'passenger' || modeId === 'express' || modeId === 'xbus';
  // 🔎 찾기 · 📍 지금 지도에서 바로 출발할 수 있는 노선 (태블릿은 동네 둘레 지도만 있어요)
  const matchQ = (r) => { const q = (busPick.q || '').trim(); if (!q) return true; return String(r.id).includes(q) || (r.name || '').includes(q) || (r.from || '').includes(q) || (r.to || '').includes(q); };
  const nearNow = (r) => {
    const W = app.W; if (!W || !app.isLite || !app.isLite()) return true;
    if (r.region) return false;
    const R = W.routes.find((x) => x.id === r.id && !x.region);
    if (R) return !R.liteCut || R.cutFrom === R.realFrom;
    const h = W.routeHome && W.routeHome(r.id); if (!h || !W.liteC) return false;
    return Math.hypot(h.start ? h.start.x - W.liteC.x : h.center.x - W.liteC.x, h.start ? h.start.z - W.liteC.z : h.center.z - W.liteC.z) < 2400;
  };
  const sortNear = (l) => (app.isLite && app.isLite() ? [...l].sort((a, b) => (nearNow(b) ? 1 : 0) - (nearNow(a) ? 1 : 0)) : l);
  function drawSum(sel) {
    const box = $('#bs-sum'); if (!box || !sel) return;
    const near = nearNow(sel), T = BUS_TYPES[sel.type] || BUS_TYPES.trunk;
    const nSt = sel.stops ? (sel.stops.length || sel.stops) : (sel.nStops || '');
    box.innerHTML = `<div class="bs-sum-top"><span class="rno big" style="background:${sel.color || T.color}">${sel.id}</span><div><b>${sel.from && sel.to ? `${sel.from} ↔ ${sel.to}` : sel.name}</b><small>${T.ko}버스 · ${coName(sel)}${sel.km ? ' · ' + sel.km + 'km' : ''}</small></div></div>
      <div class="bs-sum-st ${near ? 'ok' : 'go'}">${near ? '📍 지금 있는 동네에서 바로 출발해요' : `🚚 ${sel.region ? '그 도시' : (sel.from || '기점')} 쪽 지도로 옮긴 뒤 출발해요 (잠깐 준비 화면)`}</div>`;
  }
  const draw = () => {
    if (noRoute) {
      if (modeId === 'xbus' && !HB_PLANS[busPick.plan]) busPick.plan = 'short';
      $('#bs-routes').innerHTML = modeId === 'xbus'
        ? `<div class="tip big">🚌 <b>고속버스 광주 → 서울</b> — 진짜 고속도로를 직접 달려요<br>호남 → 논산천안 → 경부고속도로 · 나들목 44곳 · 터널 8곳 · 휴게소 · 요금소가 실제 자리 그대로예요.<br>☕ 서울 방향 휴게소에 들어가 <b>서서 앞문을 열면</b> 휴식 보너스 · 🚫 제한속도 +15 넘게 오래 달리면 감점</div>
          <div class="tip"><b>얼마나 달릴까요?</b></div><div class="rlist">${Object.entries(HB_PLANS).map(([k, p]) => `<button class="route-row ${busPick.plan === k ? 'sel' : ''}" data-plan="${k}"><span class="rno" style="background:#1f5fbf">${p.name}</span><span><b>${p.desc}</b><small>${p.parts}</small></span></button>`).join('')}</div>`
        : modeId === 'express'
        ? `<div class="tip big">🛣️ <b>직행 광주 → 서울</b><br>① 광천 종합버스터미널 승차장에서 <b>앞문을 열어</b> 손님 41명을 태워요<br>② 문을 닫고 시내를 빠져나가 <b>고속도로 나들목(IC)</b>까지 운전<br>③ 고속도로 구간은 빨리 가기 (휴게소에서 한 번 쉬어요)<br>④ 서울 시내에서 <b>서울고속버스터미널</b>까지 직접 운전해 도착!<br><small class="muted">직행이라 중간 정류장에 서지 않아요. 회사 버스는 우등 고상버스가 나와요.</small></div>`
        : `<div class="tip big">👥 <b>단체 손님 전세버스</b><br>오늘 손님은 그때그때 달라요: 유치원 소풍 · 야구 응원단 · 어르신 나들이 · 결혼식 하객 · 수학여행<br>① 손님이 기다리는 곳에 멈추고 <b>앞문 열기</b> → 다 타면 출발<br>② 목적지까지 <b>부드럽게</b> — 손님 기분 😄 이 점수예요<br>③ 가는 길에 손님 <b>부탁</b>(화장실 · 사진 · 멀미)을 들어주면 보너스<br><small class="muted">노선 운행처럼 정류장마다 서는 게 아니에요.</small></div>`;
      $('#bs-buses').innerHTML = `<button class="route-row ${busPick.bus === 'company' ? 'sel' : ''}" data-b="company"><span class="rno" style="background:#555">회사</span><span><b>회사 버스</b><small>${modeId === 'express' || modeId === 'xbus' ? '우등 고상버스' : '시내 저상버스'}</small></span></button>` + buses.map((o) => `<button class="route-row ${busPick.bus === o.uid ? 'sel' : ''}" data-b="${o.uid}"><span class="rno" style="background:${o.busCfg && o.busCfg.liv ? o.busCfg.liv.top : LIVERY_BY_ID[o.livery]?.top || '#555'}">내꺼</span><span><b>${o.nick ? '🛠️ ' + esc(o.nick) : vehTitle(BY_ID[o.id])}</b>${o.nick ? `<small>${vehTitle(BY_ID[o.id])}</small>` : ''}</span></button>`).join('');
      $$('#bs-buses [data-b]').forEach((b) => b.onclick = () => { busPick.bus = b.dataset.b === 'company' ? 'company' : Number(b.dataset.b); draw(); });
      $$('#bs-routes [data-plan]').forEach((b) => b.onclick = () => { busPick.plan = b.dataset.plan; draw(); });
      return;
    }
    const all = routes();
    if (!all.length) { const p = Math.round(((app.G && app.G.worldP) || 0) * 100); $('#bs-routes').innerHTML = `<div class="tip">🗺️ 광주 실제 지도와 실제 버스 노선을 준비하고 있어요… <b>${p}%</b><div class="gl-bar" style="margin-top:8px"><i style="width:${p}%"></i></div></div>`; $('#bs-buses').innerHTML = ''; setTimeout(() => { if (current === 'bussetup') { draw(); drawDir(); } }, 600); return; }
    if (!all.find((r) => r.id === busPick.route) || (!busPick.touched && app.isLite && app.isLite() && !nearNow(all.find((r) => r.id === busPick.route)))) { const nr = sortNear(all)[0]; busPick.route = (nr || all[0]).id; }
    const sel = all.find((r) => r.id === busPick.route);
    const T = BUS_TYPES[sel.type] || BUS_TYPES.trunk;
    const model = (app.routeModel && app.routeModel(sel)) || T.models[0];
    const tabs = [['all', '전체', '#36d1c4'], ...Object.entries(BUS_TYPES).map(([k, v]) => [k, v.ko, v.color])];
    const cs = cities();
    $('#bs-routes').innerHTML = (cs.length > 1 ? `<div class="bs-city"><span>도시</span><select id="bs-citysel">${cs.map(([k, n, c]) => `<option value="${k}" ${(busPick.city || 'gwangju') === k ? 'selected' : ''}>${n} (${c}개 노선)</option>`).join('')}</select></div>${(busPick.city || 'gwangju') !== 'gwangju' ? `<div class="tip">🗺️ <b>${(cs.find((c) => c[0] === busPick.city) || [])[1] || ''}</b> 지도는 출발할 때 받아요 (처음엔 조금 걸려요)</div>` : ''}` : '') + `<div class="tabs rtabs">${tabs.map(([k, n, c]) => `<button class="${busPick.type === k ? 'sel' : ''}" data-t="${k}"><i style="background:${c}"></i>${n} <small>${k === 'all' ? all.length : all.filter((r) => r.type === k).length}</small></button>`).join('')}</div>
      <div class="rlist">${sortNear(all.filter((r) => (busPick.type === 'all' || r.type === busPick.type) && matchQ(r))).map((r) => `<button class="route-row ${busPick.route === r.id ? 'sel' : ''}" data-r="${r.id}"><span class="rno" style="background:${r.color}">${r.region && r.name ? r.name : r.id}</span><span><b>${app.isLite && app.isLite() && nearNow(r) ? '<em class="tag near">바로 출발</em> ' : ''}${r.name}${r.custom ? ' <em class="tag">내 노선</em>' : ''}${r.real && (S.realDone || {})[r.id] ? ` <em class="tag real">🏅 완주 ${S.realDone[r.id]}번</em>` : ''}</b><small>${r.dest}</small><small class="rmeta">${r.regionName && !r.stops ? `🗺️ ${r.regionName} — 고르면 ${r.regionName} 지도를 받아요 · ` : r.regionName ? `${r.regionName} · ` : ''}${BUS_TYPES[r.type]?.ko || ''} · 정류장 ${r.stops ? r.stops.length : '-'}곳 · ${r.len ? (r.len / 1000).toFixed(1) + 'km' : ''} · ${coName(r)}</small></span></button>`).join('')}</div>`;
    $('#bs-buses').innerHTML = `<div class="tip">🚌 <b>${T.ko}버스</b> — ${T.desc}${T.stopEvery > 1 ? '<br>⚡ 급행·좌석은 주요 정류장에만 서요.' : ''}</div>` + [`<button class="route-row ${busPick.bus === 'company' ? 'sel' : ''}" data-b="company"><span class="rno" style="background:${T.color}">회사</span><span><b>${coName(sel)} 배차 버스 · ${vehTitle(BY_ID[model])}</b><small>노선 유형에 맞는 회사 버스로 무료 운행</small></span></button>`,
      ...buses.map((o) => `<button class="route-row ${busPick.bus === o.uid ? 'sel' : ''}" data-b="${o.uid}"><span class="rno" style="background:${o.busCfg && o.busCfg.liv ? o.busCfg.liv.top : LIVERY_BY_ID[o.livery]?.top || '#555'}">내꺼</span><span><b>${o.nick ? '🛠️ ' + esc(o.nick) : vehTitle(BY_ID[o.id])}</b><small>${o.plate} · ${o.company}</small></span></button>`)].join('');
    $$('#bs-routes [data-t]').forEach((b) => b.onclick = () => { busPick.type = b.dataset.t; draw(); });
    $$('#bs-routes [data-city]').forEach((b) => b.onclick = () => { busPick.city = b.dataset.city; busPick.type = 'all'; busPick.route = null; draw(); drawDir(); });
    { const cs2 = $('#bs-citysel'); if (cs2) cs2.onchange = () => { busPick.city = cs2.value; busPick.type = 'all'; busPick.route = null; draw(); drawDir(); }; }
    drawSum(sel);
    $$('#bs-routes [data-r]').forEach((b) => b.onclick = () => { busPick.route = b.dataset.r; busPick.touched = true; draw(); drawDir(); });
    $$('#bs-buses [data-b]').forEach((b) => b.onclick = () => { busPick.bus = b.dataset.b === 'company' ? 'company' : Number(b.dataset.b); draw(); });
  };
  // 🚀 최고속도 설정 (뉴 슈퍼 에어로시티 저상 · 고상) — 회사 버스 · 내 버스 모두 이 차종이면 적용
  function drawVmax() {
    let box = $('#bs-vmax'); if (!box) { box = document.createElement('div'); box.id = 'bs-vmax'; box.className = 'bs-fuel bs-vmax'; ($('#bs-advbox') || $('#bs-start')).appendChild(box); }
    if (app.vmaxPanelHtml) { box.innerHTML = app.vmaxPanelHtml('bs'); app.bindVmax(box); return; }
    const rows = [['hb_super_low', '뉴 슈퍼 에어로시티 저상'], ['hb_super_high', '뉴 슈퍼 에어로시티 고상']].filter(([id]) => BY_ID[id]);
    box.innerHTML = `<b>🚀 최고속도</b>${rows.map(([id, n]) => { const D = cfgDefaults(BY_ID[id]); const v = (S.cfgBy && S.cfgBy[id] && S.cfgBy[id].vmax) || D.vmax; return `<span class="vm-row"><small>${n}</small><button data-vm="${id}" data-d="-10">−</button><b>${Math.round(v)} km/h</b><button data-vm="${id}" data-d="10">＋</button>${v !== D.vmax ? `<button data-vm="${id}" data-d="0" title="기본값 ${D.vmax}km/h">↺</button>` : ''}</span>`; }).join('')}<small>40 ~ 160 km/h · 실제 시내버스는 보통 80~90 km/h로 제한돼요</small>`;
    $$('#bs-vmax [data-vm]').forEach((b) => b.onclick = () => {
      const id = b.dataset.vm, D = cfgDefaults(BY_ID[id]); S.cfgBy = S.cfgBy || {};
      const cur = (S.cfgBy[id] && S.cfgBy[id].vmax) || D.vmax, d = Number(b.dataset.d);
      const v = d === 0 ? D.vmax : clamp(Math.round((cur + d) / 10) * 10, 40, 160);
      if (v === D.vmax && S.cfgBy[id]) { delete S.cfgBy[id].vmax; if (!Object.keys(S.cfgBy[id]).length) delete S.cfgBy[id]; }
      else S.cfgBy[id] = { ...(S.cfgBy[id] || {}), vmax: v };
      save(); drawVmax();
    });
  }
  drawVmax();
  function drawDir() {
    let box = $('#bs-dir'); if (!box) { box = document.createElement('div'); box.id = 'bs-dir'; box.className = 'bs-fuel bs-dir'; $('#bs-start').before(box); }
    const sel = noRoute ? null : routes().find((r) => r.id === busPick.route);
    if (!sel || !sel.from || !sel.to) { box.style.display = 'none'; return; }
    box.style.display = '';
    const d = busPick.dir ? 1 : 0;
    box.innerHTML = `<b>➡️ 운행 방향</b>${[[0, `${sel.from} → ${sel.to}`], [1, `${sel.to} → ${sel.from}`]].map(([k, n]) => `<button data-dir="${k}" class="${d === k ? 'sel' : ''}">${n}</button>`).join('')}<small>실제 노선처럼 한 방향 끝까지 (종점에서 끝나요)</small>`;
    $$('#bs-dir [data-dir]').forEach((b) => b.onclick = () => { busPick.dir = Number(b.dataset.dir); $$('#bs-dir [data-dir]').forEach((x) => x.classList.toggle('sel', x === b)); });
  }
  draw();
  // 연료 고르기 (디젤 · CNG) — 전기버스는 전기 그대로
  { const fz = S.settings.busFuel || 'auto';
    let box = $('#bs-fuel'); if (!box) { box = document.createElement('div'); box.id = 'bs-fuel'; box.className = 'bs-fuel'; ($('#bs-advbox') || $('#bs-start')).appendChild(box); }
    box.innerHTML = `<b>⛽ 연료</b>${[['auto', '차 그대로'], ['diesel', '🛢️ 디젤'], ['cng', '🔵 CNG 천연가스']].map(([k, n]) => `<button data-fz="${k}" class="${fz === k ? 'sel' : ''}">${n}</button>`).join('')}<small>전기·수소 버스는 연료를 바꿀 수 없어요</small>`;
    $$('#bs-fuel [data-fz]').forEach((b) => b.onclick = () => { S.settings.busFuel = b.dataset.fz; save(); $$('#bs-fuel [data-fz]').forEach((x) => x.classList.toggle('sel', x === b)); });
  }
  // 운행 시간: 지금 · 🌅 첫차 · 🌙 막차
  { let box = $('#bs-shift'); if (!box) { box = document.createElement('div'); box.id = 'bs-shift'; box.className = 'bs-fuel'; ($('#bs-advbox') || $('#bs-start')).appendChild(box); }
    const sh = busPick.shift || 'now';
    box.innerHTML = `<b>🕐 운행 시간</b>${[['now', '지금'], ['first', '🌅 첫차 05:20'], ['last', '🌙 막차 23:10']].map(([k, n]) => `<button data-sh="${k}" class="${sh === k ? 'sel' : ''}">${n}</button>`).join('')}<small>첫차 · 막차는 손님이 적고 길이 한산해요 · 완주하면 수당 +50%</small>`;
    $$('#bs-shift [data-sh]').forEach((b) => b.onclick = () => { busPick.shift = b.dataset.sh; $$('#bs-shift [data-sh]').forEach((x) => x.classList.toggle('sel', x === b)); });
  }
  // 운행 방향 (실제 노선: 기점 → 종점 / 종점 → 기점 — 한 방향씩 운행해요)
  drawDir();
  // 내 노선 만들기 (지도에서 교차로를 찍어서) → 관리자 노선 편집기
  { let b = $('#bs-make'); if (!b) { b = document.createElement('button'); b.id = 'bs-make'; b.className = 'bs-make'; ($('#bs-advbox') || $('#bs-start')).appendChild(b); }
    b.innerHTML = '🛠️ 내 노선 만들기 <small>지도에서 교차로를 차례로 눌러 나만의 노선 · 번호 · 색 정하기</small>';
    b.onclick = () => app.openAdmin && app.openAdmin('editor');
  }
  { const q = $('#bs-q'); if (q) { q.value = busPick.q || ''; q.oninput = () => { busPick.q = q.value; draw(); }; q.parentElement.style.display = noRoute ? 'none' : ''; } }
  $('#bs-start').onclick = () => (app.startModeUI || app.startMode)(modeId, { route: modeId === 'xbus' ? null : busPick.route, region: busPick.city && busPick.city !== 'gwangju' ? busPick.city : null, dir: busPick.dir ? 1 : 0, bus: busPick.bus, fuel: S.settings.busFuel || 'auto', shift: busPick.shift && busPick.shift !== 'now' ? busPick.shift : null, plan: busPick.plan || 'short' });
}

// ===== 판매점 =====
let shopBrand = 'hanbit', shopSel = null, compare = [], shopCfg = { trim: 0, opts: [], seat: null, scol: null };
function renderShop() {
  refreshMoney();
  $('#shop-brands').innerHTML = `<div class="sec">승용차 전시장</div>` + BRANDS.filter((b) => b.kind === 'car').map(brandBtn).join('') + `<div class="sec">버스 전시장</div>` + BRANDS.filter((b) => b.kind === 'bus').map(brandBtn).join('');
  function brandBtn(b) { return `<button class="brand ${shopBrand === b.id ? 'sel' : ''}" data-b="${b.id}"><i style="background:${b.color}">${b.en[0]}</i><span><b>${b.name}</b><small>${b.note}</small></span></button>`; }
  $$('#shop-brands .brand').forEach((x) => x.onclick = () => { shopBrand = x.dataset.b; shopSel = null; renderShop(); });
  const list = ALL.filter((v) => v.brand === shopBrand && !v.hidden);
  if (!shopSel || shopSel.brand !== shopBrand) { shopSel = list[0]; shopCfg = { trim: 0, opts: [], seat: null, scol: null }; }
  $('#shop-list').innerHTML = list.map((v) => {
    const owned = S.owned.some((o) => o.id === v.id);
    return `<button class="vcard ${shopSel.id === v.id ? 'sel' : ''}" data-v="${v.id}"><b>${v.name}</b><small>${v.cls}${v.ev ? ' · ⚡전기' : ''}</small><small class="ref">${v.trims ? `트림 ${v.trims.length}개${v.hasHybrid ? ' · <span class="ptag k-hev">하이브리드</span>' : ''}${v.kinds && v.kinds.includes('diesel') ? ' · 디젤' : ''}` : (v.ref ? '모티브: ' + v.ref : v.cls)}</small><em>${won(v.price)}${v.trims && v.trims.length > 1 ? '~' : ''}</em>${owned ? '<span class="badge">보유</span>' : ''}</button>`;
  }).join('');
  $$('#shop-list .vcard').forEach((x) => x.onclick = () => { shopSel = BY_ID[x.dataset.v]; shopCfg = { trim: 0, opts: [], seat: null, scol: null }; renderShop(); });
  const v = shopSel;
  const isCar = v.type === 'car' && v.trims;
  const std = isCar ? trimStd(v, shopCfg.trim) : [];
  shopCfg.opts = shopCfg.opts.filter((o) => !std.includes(o) && optFits(OPT_BY_ID[o], v));
  // 시트: 이 차에서 고를 수 있는 것만 · 색도 시트 종류에 맞게
  const trP = isCar ? v.trims[shopCfg.trim].p : 0, sch = isCar ? seatChoices(v, trP) : [];
  if (isCar && !sch.includes(shopCfg.seat)) shopCfg.seat = sch[0];
  const scs = isCar ? seatColors(shopCfg.seat) : [];
  if (isCar && !scs.includes(shopCfg.scol)) shopCfg.scol = scs[0];
  const seatP = isCar ? seatPrice(v, shopCfg.seat, trP) : 0;
  const optSum = shopCfg.opts.reduce((a, o) => a + optPrice(OPT_BY_ID[o], v, shopCfg.trim), 0);
  const total = isCar ? v.trims[shopCfg.trim].p + optSum + seatP : v.price;
  const pf = isCar ? ptPerf(v, shopCfg.trim) : null;
  $('#shop-detail').innerHTML = `
    <div class="pv" id="shop-pv"></div>
    <div class="dt-head"><div><h2>${vehTitle(v)}</h2><p>${v.cls}${v.ref ? (isCar ? ' · ' + v.ref : ' · 모티브: ' + v.ref) : ''}${v.type === 'bus' ? (v.low ? ' · 저상(바닥 낮음)' : ' · 고상(계단 있음)') : ' · 📺 ' + huName(huTheme(v), v)}</p></div><div class="price">${won(total)}</div></div>
    ${isCar ? `<div class="trimbox"><div class="tb-h">① 엔진 · 트림 고르기 <small>(엔진마다 힘이 달라요)</small></div>${[...new Set(v.trims.map((t) => t.pt))].map((pt) => { const i0 = v.trims.findIndex((t) => t.pt === pt), k = v.trims[i0].kind, pp = ptPerf(v, i0); return `<div class="ptrow"><span class="ptag k-${k}">${PT_NAME[k] || pt}</span><small>${pt}</small><small class="ptperf">⚙️ 약 ${pp.hp}마력 · 0→100km/h ${pp.acc}초</small></div><div class="trims">${v.trims.map((t, i) => (t.pt !== pt ? '' : `<button class="${shopCfg.trim === i ? 'sel' : ''}" data-ti="${i}"><b>${t.n}</b><small>${won(t.p)}</small></button>`)).join('')}</div>`; }).join('')}
      <div class="tb-h">② 시트 · 실내 색 <small>(차값 · 브랜드에 따라 고를 수 있는 가죽이 달라요 · 운전석 시점에서 보여요 · 시트 가격은 게임용)</small></div>
      <div class="trims seats">${sch.map((id) => { const x = SEAT_BY_ID[id], p = seatPrice(v, id, trP); return `<button class="${shopCfg.seat === id ? 'sel' : ''}" data-seat="${id}"><b>${x.name}</b><small>${p ? '+' + won(p) : '기본'}</small></button>`; }).join('')}</div>
      <div class="scols">${scs.map((id) => { const c = SEAT_COLORS.find((x) => x.id === id); return `<button class="scol ${shopCfg.scol === id ? 'sel' : ''}" data-scol="${id}" title="${c.name}"><i style="background:${c.c}"></i>${c.name}</button>`; }).join('')}</div>
      <div class="tb-h">③ 옵션 고르기 <small>(이 차에서 고를 수 있는 옵션만 보여요 · ✔ 기본 포함은 이 트림에 이미 들어 있어요 · ${REAL && OPT_REAL[v.id] ? '이름 · 가격은 실제 선택품목 (긴급 조향만 게임용)' : '이 차의 옵션 가격은 게임용'})</small></div>
      <div class="optlist">${OPTIONS.filter((o) => optFits(o, v) || std.includes(o.id)).map((o) => { const inc = std.includes(o.id), on = inc || shopCfg.opts.includes(o.id); return `<label class="opt ${on ? 'on' : ''} ${inc ? 'inc' : ''}"><input type="checkbox" data-o="${o.id}" ${on ? 'checked' : ''} ${inc ? 'disabled' : ''}><span class="oi">${o.icon}</span><span><b>${optName(o, v)}</b><small>${o.desc}</small></span><em>${inc ? '기본 포함' : '+' + won(optPrice(o, v, shopCfg.trim))}</em></label>`; }).join('')}</div>
      <div class="tb-sum">트림 ${won(v.trims[shopCfg.trim].p)}${seatP ? ` + 시트 ${won(seatP)}` : ''} + 옵션 ${won(optSum)} = <b>${won(total)}</b></div></div>` : ''}
    ${specBars(v, null, shopCfg.trim)}
    <div class="dt-btns"><button class="primary" id="buy">구매하기</button><button id="cmp">${compare.includes(v.id) ? '비교에서 빼기' : '성능 비교에 담기'}</button></div>`;
  if (!preview) preview = new Preview();
  preview.mount($('#shop-pv'));
  preview.show(v, { color: v.type === 'bus' ? undefined : '#1c3a72', livery: v.livery, route: v.type === 'bus' ? '000' : undefined, dest: '빛고을 판매점', routeColor: '#22bfb0' });
  $$('#shop-detail [data-ti]').forEach((b) => b.onclick = () => { shopCfg.trim = Number(b.dataset.ti); renderShop(); });
  $$('#shop-detail [data-seat]').forEach((b) => b.onclick = () => { shopCfg.seat = b.dataset.seat; renderShop(); });
  $$('#shop-detail [data-scol]').forEach((b) => b.onclick = () => { shopCfg.scol = b.dataset.scol; renderShop(); });
  $$('#shop-detail [data-o]').forEach((c) => c.onchange = () => { const id = c.dataset.o; shopCfg.opts = c.checked ? [...shopCfg.opts, id] : shopCfg.opts.filter((x) => x !== id); renderShop(); });
  $('#buy').onclick = async () => {
    const what = isCar ? `${vehTitle(v)} ${v.trims[shopCfg.trim].pt} ${v.trims[shopCfg.trim].n}` : vehTitle(v);
    const optTxt = isCar ? `<p class="muted">엔진: ${v.trims[shopCfg.trim].pt} (약 ${pf.hp}마력) · 시트: ${SEAT_BY_ID[shopCfg.seat].name} ${SEAT_COLORS.find((c) => c.id === shopCfg.scol).name}${shopCfg.opts.length ? `<br>옵션: ${shopCfg.opts.map((o) => optName(OPT_BY_ID[o], v)).join(', ')}` : ''}</p>` : '';
    if (S.money < total) return modal(`<h3>돈이 부족해요</h3><p>${won(total - S.money)}이 더 필요해요.<br>버스 운전 모드나 미션으로 돈을 모아 보세요!</p>`);
    if (!(await confirmBox(`<h3>${what}</h3>${optTxt}<p>${won(total)}에 구매할까요?</p><p class="muted">구매 후 남는 돈: ${won(S.money - total)}</p>`))) return;
    S.money -= total;
    const o = newOwned(v.id, { color: v.type === 'bus' ? '#ffffff' : '#eeeeec', trim: isCar ? shopCfg.trim : 0, opts: isCar ? [...shopCfg.opts] : [], paid: total, interior: isCar ? { seat: shopCfg.seat, color: shopCfg.scol } : undefined });
    S.owned.push(o); S.current = o.uid; save();
    app.audio?.coin();
    await modal(`<h3>🎉 구매 완료!</h3><p>${vehTitle(v)}이(가) ${v.type === 'bus' ? '버스 차고' : '내 차고'}에 들어왔어요.<br>번호판: <b>${o.plate}</b></p>`);
    renderShop();
  };
  $('#cmp').onclick = () => {
    if (compare.includes(v.id)) compare = compare.filter((x) => x !== v.id);
    else { compare.push(v.id); if (compare.length > 3) compare.shift(); }
    renderShop();
  };
  $('#compare-bar').innerHTML = compare.length ? `<span>비교함:</span>${compare.map((id) => `<b>${BY_ID[id].name}</b>`).join('')}<button class="primary" id="cmp-go">성능 비교 (${compare.length})</button><button id="cmp-clear">비우기</button>` : '<span class="muted">차량 2~3대를 비교함에 담으면 성능을 나란히 비교할 수 있어요</span>';
  if (compare.length) {
    $('#cmp-go').onclick = () => {
      const vs = compare.map((id) => BY_ID[id]);
      const row = (label, f) => `<tr><th>${label}</th>${vs.map((x) => `<td>${f(x)}</td>`).join('')}</tr>`;
      modal(`<h3>차량별 성능 비교</h3><table class="cmp"><tr><th></th>${vs.map((x) => `<th>${x.name}</th>`).join('')}</tr>
        ${row('가격', (x) => won(x.price))}${row('최고속도', (x) => x.vmax + ' km/h')}${row('0→100km/h', (x) => x.acc + '초')}
        ${row('출력', (x) => x.hp + ' 마력')}${row('무게', (x) => x.mass.toLocaleString() + ' kg')}${row('회전반경', (x) => x.turnR + ' m')}
        ${row('제동거리(100→0)', (x) => Math.round((27.8 * 27.8) / (2 * (x.type === 'bus' ? 5 : 8.6))) + ' m')}${row('크기', (x) => `${x.len}×${x.wid}×${x.hei}`)}${row('연료', (x) => (x.ev ? '전기' : x.cng ? 'CNG' : x.type === 'bus' ? '디젤' : '가솔린'))}</table>`);
    };
    $('#cmp-clear').onclick = () => { compare = []; renderShop(); };
  }
}

// 차고: 지금 시트 · 바꾸기
// 차고: 계기판 디자인 (모양 · 포인트 색) — 공짜로 바꿀 수 있어요
const CLU_STYLES = [['auto', '자동 (차종 기본)'], ['duo', '두 고리 + 주행 정보'], ['digital', '디지털'], ['analog', '아날로그 바늘'], ['slim', '얇은 띠 화면']];
const CLU_COLORS = [['auto', '자동', '#888'], ['#36d1c4', '청록', '#36d1c4'], ['#4aa3ff', '파랑', '#4aa3ff'], ['#ff5a4a', '빨강 (스포츠)', '#ff5a4a'], ['#e0b25a', '금색 (고급)', '#e0b25a'], ['#e8eef2', '흰색', '#e8eef2'], ['#a78bfa', '보라', '#a78bfa']];
function clusterBox(sel) {
  const c = sel.cluster || {};
  return `<div class="seatbox"><div class="tb-h">🕹️ 계기판 디자인 <small>(공짜 · 운전석 시점에서 보여요)</small></div>
    <div class="trims seats">${CLU_STYLES.map(([id, n]) => `<button class="${(c.style || 'auto') === id ? 'sel' : ''}" data-cst="${id}"><b>${n}</b></button>`).join('')}</div>
    <div class="scols">${CLU_COLORS.map(([id, n, col]) => `<button class="scol ${(c.color || 'auto') === id ? 'sel' : ''}" data-ccol="${id}"><i style="background:${col}"></i>${n}</button>`).join('')}</div></div>`;
}
function seatBox(spec, sel) {
  const it = sel.interior || { seat: seatChoices(spec)[0], color: 'black' };
  const cur = SEAT_BY_ID[it.seat], col = SEAT_COLORS.find((c) => c.id === it.color) || SEAT_COLORS[0];
  return `<div class="seatbox"><div class="tb-h">💺 시트 · 실내 색 — 지금: <b>${cur ? cur.name : '-'} · ${col.name}</b> <small>(바꾸면 공임 포함)</small></div>
    <div class="trims seats">${seatChoices(spec).map((id) => `<button class="${it.seat === id ? 'sel' : ''}" ${it.seat === id ? 'disabled' : `data-gseat="${id}"`}><b>${SEAT_BY_ID[id].name}</b><small>${it.seat === id ? '장착됨' : won(Math.round(seatPrice(spec, id) * 1.3 + 300000))}</small></button>`).join('')}</div>
    <div class="scols">${seatColors(it.seat).map((id) => { const c = SEAT_COLORS.find((x) => x.id === id); return `<button class="scol ${it.color === id ? 'sel' : ''}" ${it.color === id ? 'disabled' : `data-gscol="${id}"`}><i style="background:${c.c}"></i>${c.name}</button>`; }).join('')}</div></div>`;
}
// ===== 차고 =====
let garageSel = {}, garageTab = 'info';
function renderGarage(type) {
  refreshMoney();
  const scr = type === 'bus' ? 'busgarage' : 'garage';
  const root = $(`#s-${scr} .garage`);
  const list = S.owned.filter((o) => BY_ID[o.id].type === type);
  if (!list.length) {
    root.innerHTML = `<div class="empty"><p>${type === 'bus' ? '아직 보유한 버스가 없어요.<br>버스 운전 모드에서는 회사 버스를 무료로 운행할 수 있어요!' : '보유한 차가 없어요.'}</p>${type === 'bus' ? '<button class="primary" data-go="busbuild">🛠️ 내 버스 만들기</button> ' : ''}<button class="${type === 'bus' ? '' : 'primary'}" data-go="shop">🏬 판매점 가기</button></div>`;
    bindGo(root); return;
  }
  let sel = ownedBy(garageSel[type]) || list.find((o) => o.uid === S.current) || list[0];
  garageSel[type] = sel.uid;
  const spec = BY_ID[sel.id];
  const tabs = type === 'bus' ? [['info', '기본'], ['livery', '도색'], ['plate', '번호판'], ['tune', '튜닝'], ['cfg', '구성']] : [['info', '기본'], ['opt', '옵션'], ['paint', '색상'], ['wheel', '휠'], ['plate', '번호판'], ['tune', '튜닝'], ['cfg', '구성']];
  if (!tabs.find((t) => t[0] === garageTab)) garageTab = 'info';
  const tuneVal = (o) => o.tune.engine + o.tune.brake + o.tune.handling;
  const basePrice = sel.paid || (spec.trims ? spec.trims[sel.trim || 0].p : spec.price);
  const sellPrice = Math.round(basePrice * 0.6 + tuneVal(sel) * spec.price * 0.02);
  root.innerHTML = `
    <div class="g-list">${list.map((o) => `<button class="vcard ${o.uid === sel.uid ? 'sel' : ''}" data-u="${o.uid}"><b>${BY_ID[o.id].name}</b><small>${brandName(BY_ID[o.id].brand)}</small><small class="ref">${o.plate}</small>${o.uid === S.current ? '<span class="badge">운전 중</span>' : ''}</button>`).join('')}</div>
    <div class="g-main">
      <div class="pv" id="g-pv"></div>
      <div class="dt-head"><div><h2>${vehTitle(spec)} ${trimName(sel)}</h2><p>${spec.cls} · ${sel.plate}${type === 'car' ? ' · 옵션 ' + OPTIONS.filter((o) => hasOpt(sel, o.id)).map((o) => o.icon).join('') : ''}</p></div><button class="primary" id="g-drive">${sel.uid === S.current ? '✔ 운전할 차량' : '이 차로 운전하기'}</button></div>
      <div class="tabs">${tabs.map(([k, n]) => `<button class="${garageTab === k ? 'sel' : ''}" data-t="${k}">${n}</button>`).join('')}</div>
      <div class="tab-body" id="g-body"></div>
    </div>`;
  $$('.g-list .vcard', root).forEach((b) => b.onclick = () => { garageSel[type] = Number(b.dataset.u); renderGarage(type); });
  $$('.tabs button', root).forEach((b) => b.onclick = () => { garageTab = b.dataset.t; renderGarage(type); });
  $('#g-drive').onclick = () => { S.current = sel.uid; save(); renderGarage(type); app.onVehicleChanged?.(); };
  if (type === 'bus') { const hb = document.createElement('button'); hb.className = 'bb-open'; hb.textContent = '🛠️ 버스 만들기로 고치기'; hb.onclick = () => { bbStart(sel.uid); show('busbuild'); }; $('.dt-head', root).appendChild(hb); }
  if (!preview) preview = new Preview();
  preview.mount($('#g-pv'));
  preview.show(spec, { color: sel.color, wheel: sel.wheel, plate: sel.plate, livery: sel.livery, company: sel.company, route: '회송', dest: '차고지', routeColor: '#555' });
  const body = $('#g-body');
  const pay = async (cost, what, fn) => {
    if (S.money < cost) return modal(`<h3>돈이 부족해요</h3><p>${what}에 ${won(cost)}이 필요해요.</p>`);
    if (cost > 0 && !(await confirmBox(`<p>${what} — ${won(cost)}</p>`))) return;
    S.money -= cost; fn(); save(); app.onVehicleChanged?.(); renderGarage(type);
  };
  if (garageTab === 'cfg') {
    renderConfig(body, spec, sel, { onClose: () => { garageTab = 'info'; renderGarage(type); }, onSaved: () => app.onVehicleChanged?.() });
    body.classList.add('cfg-in');
    return;
  }
  body.classList.remove('cfg-in');
  if (garageTab === 'info') {
    body.innerHTML = `${specBars(spec, sel)}<div class="dt-btns"><button class="danger" id="g-sell">판매하기 (${won(sellPrice)})</button></div>`;
    $('#g-sell').onclick = async () => {
      if (S.owned.length <= 1) return modal('<p>마지막 한 대는 팔 수 없어요.</p>');
      if (!(await confirmBox(`<h3>${vehTitle(spec)} 판매</h3><p>${won(sellPrice)}에 팔까요?</p>`))) return;
      S.money += sellPrice; S.owned = S.owned.filter((o) => o.uid !== sel.uid);
      if (S.current === sel.uid) S.current = S.owned[0].uid;
      delete garageSel[type]; save(); app.onVehicleChanged?.(); renderGarage(type);
    };
  } else if (garageTab === 'opt') {
    const std = trimStd(spec, sel.trim || 0);
    body.innerHTML = `${spec.type !== 'bus' ? clusterBox(sel) + seatBox(spec, sel) : ''}<div class="optlist">${OPTIONS.filter((o) => optFits(o, spec) || hasOpt(sel, o.id)).map((o) => { const inc = std.includes(o.id), on = hasOpt(sel, o.id); return `<div class="opt ${on ? 'on' : ''} ${inc ? 'inc' : ''}"><span class="oi">${o.icon}</span><span><b>${optName(o, spec)}</b><small>${o.desc}</small></span>${on ? `<em>${inc ? '트림 기본' : '장착됨'}</em>${!inc ? `<button data-rm="${o.id}">떼기</button>` : ''}` : `<button class="primary" data-add="${o.id}">달기 ${won(Math.round(optPrice(o, spec, sel.trim) * 1.2))}</button>`}</div>`; }).join('')}</div><p class="muted">구매 후에 다는 옵션은 출고 때보다 20% 비싸요 (공임 포함). 떼어도 환불은 없어요.</p>`;
    $$('[data-cst]', body).forEach((b) => b.onclick = () => pay(0, '계기판 모양 바꾸기', () => { sel.cluster = { ...(sel.cluster || {}), style: b.dataset.cst }; }));
    $$('[data-ccol]', body).forEach((b) => b.onclick = () => pay(0, '계기판 색 바꾸기', () => { sel.cluster = { ...(sel.cluster || {}), color: b.dataset.ccol }; }));
    $$('[data-gseat]', body).forEach((b) => b.onclick = () => { const id = b.dataset.gseat, cols = seatColors(id), cur = (sel.interior || {}).color; const col = cols.includes(cur) ? cur : cols[0]; pay(Math.round(seatPrice(spec, id) * 1.3 + 300000), SEAT_BY_ID[id].name + ' 시트로 교체', () => { sel.interior = { seat: id, color: col }; }); });
    $$('[data-gscol]', body).forEach((b) => b.onclick = () => { pay(300000, '시트 색 바꾸기', () => { sel.interior = { ...(sel.interior || { seat: seatChoices(spec)[0] }), color: b.dataset.gscol }; }); });
    $$('[data-add]', body).forEach((b) => b.onclick = () => { const o = OPT_BY_ID[b.dataset.add]; pay(Math.round(optPrice(o, spec, sel.trim) * 1.2), optName(o, spec) + ' 장착', () => { sel.opts = [...(sel.opts || []), o.id]; }); });
    $$('[data-rm]', body).forEach((b) => b.onclick = () => { sel.opts = (sel.opts || []).filter((x) => x !== b.dataset.rm); save(); app.onVehicleChanged?.(); renderGarage(type); });
  } else if (garageTab === 'paint') {
    body.innerHTML = `<div class="swatches">${PAINTS.map((p) => `<button class="sw ${sel.color === p.hex ? 'sel' : ''}" data-c="${p.hex}" style="background:${p.hex}" title="${p.name}"></button>`).join('')}<label class="sw custom">직접 고르기<input type="color" id="g-color" value="${sel.color}"></label></div><p class="muted">색상 변경 비용: ${won(500000)}</p>`;
    $$('.sw[data-c]', body).forEach((b) => b.onclick = () => pay(500000, '도색', () => (sel.color = b.dataset.c)));
    $('#g-color').onchange = (e) => pay(500000, '맞춤 도색', () => (sel.color = e.target.value));
  } else if (garageTab === 'wheel') {
    body.innerHTML = `<div class="opts">${WHEELS.map((w) => `<button class="${sel.wheel === w.id ? 'sel' : ''}" data-w="${w.id}"><b>${w.name}</b><small>${w.price ? won(w.price) : '무료'}</small></button>`).join('')}</div>`;
    $$('[data-w]', body).forEach((b) => b.onclick = () => { const w = WHEELS.find((x) => x.id === b.dataset.w); pay(w.price, w.name + ' 장착', () => (sel.wheel = w.id)); });
  } else if (garageTab === 'livery') {
    body.innerHTML = `<div class="opts">${LIVERIES.map((l) => `<button class="${sel.livery === l.id ? 'sel' : ''}" data-l="${l.id}"><i class="chip" style="background:linear-gradient(${l.top} 50%, ${l.mid} 50%)"></i><b>${l.name}</b></button>`).join('')}</div>
      <div class="row"><label>버스 회사 <select id="g-company">${(app.companyNames ? app.companyNames() : COMPANIES).map((c) => `<option ${sel.company === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div><p class="muted">도색 변경 비용: ${won(2000000)}</p>`;
    $$('[data-l]', body).forEach((b) => b.onclick = () => pay(2000000, '버스 도색', () => (sel.livery = b.dataset.l)));
    $('#g-company').onchange = (e) => { sel.company = e.target.value; save(); renderGarage(type); };
  } else if (garageTab === 'plate') {
    body.innerHTML = `<div class="row"><input id="g-plate" value="${sel.plate}" maxlength="10"><button id="g-rand">무작위</button><button class="primary" id="g-pset">변경 (${won(100000)})</button></div><p class="muted">${type === 'bus' ? '영업용 노란 번호판 · 예) 70아 1234' : '예) 123가 4567'} ${spec.ev ? '· 전기차는 하늘색 번호판' : ''}</p>`;
    $('#g-rand').onclick = () => { $('#g-plate').value = (type === 'bus' ? `${70 + Math.floor(Math.random() * 9)}${'바사아자'[Math.floor(Math.random() * 4)]}` : `${100 + Math.floor(Math.random() * 299)}${'가나다라마거너더러머버서어저'[Math.floor(Math.random() * 14)]}`) + ' ' + (1000 + Math.floor(Math.random() * 9000)); };
    $('#g-pset').onclick = () => {
      const v = $('#g-plate').value.trim();
      if (!/^\d{2,3}\s?[가-힣]\s?\d{4}$/.test(v)) return modal('<p>번호판 형식이 맞지 않아요. 예) 123가 4567</p>');
      pay(100000, '번호판 변경', () => (sel.plate = v.replace(/^(\d{2,3})\s?([가-힣])\s?(\d{4})$/, '$1$2 $3')));
    };
  } else if (garageTab === 'tune') {
    const base = Math.round(spec.price * (type === 'bus' ? 0.02 : 0.04));
    const names = { engine: ['엔진', '출력·최고속도 ↑'], brake: ['브레이크', '제동거리 ↓'], handling: ['서스펜션·타이어', '코너링·접지력 ↑'] };
    body.innerHTML = `<div class="tunes">${Object.keys(names).map((k) => `<div class="tune"><b>${names[k][0]}</b><small>${names[k][1]}</small><div class="lv">${[1, 2, 3].map((l) => `<i class="${sel.tune[k] >= l ? 'on' : ''}"></i>`).join('')}</div><button ${sel.tune[k] >= 3 ? 'disabled' : ''} data-k="${k}">${sel.tune[k] >= 3 ? '최고 단계' : '업그레이드 ' + won(base * (sel.tune[k] + 1))}</button></div>`).join('')}</div>`;
    $$('[data-k]', body).forEach((b) => b.onclick = () => { const k = b.dataset.k; pay(base * (sel.tune[k] + 1), names[k][0] + ' 튜닝', () => sel.tune[k]++); });
  }
}

// ===== 맵 선택 =====
function renderMap() {
  const W = app.W;
  const thumbs = app.thumbs ? app.thumbs() : {};
  let dist = DISTRICTS.find((d) => d.spawns.includes(S.world.spawn)) || DISTRICTS[0];
  $('#map-districts').innerHTML = DISTRICTS.map((d) => `<button class="dcard ${d === dist ? 'sel' : ''}" data-d="${d.id}"><div class="en">${d.en}</div><div class="img" style="background-image:url(${thumbs[d.id] || ''})"></div><div class="ko">${d.ko}</div><small>${d.desc}</small></button>`).join('');
  $$('#map-districts .dcard').forEach((b) => b.onclick = () => { const d = DISTRICTS.find((x) => x.id === b.dataset.d); S.world.spawn = d.spawns.find((k) => W.spawns[k]) || S.world.spawn; save(); renderMap(); });
  const keys = dist.spawns.filter((k) => W.spawns[k]);
  const icons = { city: '🏙️', bridge: '🌉', highway: '🛣️', rest: '☕', tunnel: '🚇', mountain: '⛰️', coast: '🌊', industrial: '🏭', apartment: '🏢', hyocheon: '🏘️', hyocheon2: '🏘️', hw_gj: '🛣️', hw_jeongeup: '🛣️', hw_nonsan: '🛣️', hw_cheonan: '🛣️', hw_seoultg: '🛣️', hw_seoul: '🏙️', sl_jamsil: '🗼', sl_lake: '🌊', sl_sports: '🏟️', sl_coex: '🏢', sl_gangnam: '🏙️', sl_yangjae: '🛣️', sl_gwanghwamun: '🏯', sl_seoulst: '🚉', sl_seongsu: '🏭', sl_konkuk: '🎓', sl_banpo: '🚌', sl_hannam: '🌉', dj_station: '🚉', dj_dunsan: '🏛️', dj_expo: '🔬', dj_yuseong: '♨️', dj_ic: '🛣️', bs_station: '🚉', dg_dongseong: '🛍️', ic_cityhall: '🏛️', jj_airport: '✈️', sj_terminal: '🚉', sj_lake: '🏙️', ca_station: '🚉', ca_city: '🏙️', wj_terminal: '🚉', wj_city: '🏙️', ad_terminal: '🚉', ad_city: '🏙️', gs_terminal: '🚉', gs_old: '🏙️', jn_station: '🚉', jn_castle: '🏙️', gm_station: '🚉', gm_city: '🏙️', pt_station: '🚉', pt_city: '🏙️', sc2_terminal: '🚉', sc2_market: '🏙️', sg_terminal: '🚉', sg_falls: '🏙️', us_station: '🚉', us_city: '🏙️', cw_station: '🚉', cw_city: '🏙️', jj2_station: '🚉', jj2_hanok: '🏙️', cj_terminal: '🚉', cj_city: '🏙️', sw_station: '🚉', sw_hwaseong: '🏙️', ph_station: '🚉', ph_beach: '🏙️', gn_station: '🚉', gn_gyeongpo: '🏙️', cc_station: '🚉', cc_city: '🏙️', mp_station: '🚉', mp_peace: '🏙️', ys_station: '🚉', ys_city: '🏙️', sc_station: '🚉', sc_garden: '🏙️', gj2_terminal: '🚉', gj2_daereung: '🏙️', jj_city: '🏛️', jj_tapdong: '🌊', jj_nohyeong: '🏙️', gp_terminal: '✈️', gh_terminal: '✈️', ic_bupyeong: '🚉', ic_juan: '🚉', ic_chinatown: '🏮', ic_songdo: '🌳', ic_munhak: '⚾', ic_east: '🛣️', hw_ic_jc: '🔀', hw_ic_ansan: '🛣️', hw_ic_end: '🏙️', dg_station: '🚉', dg_dongdaegu: '🚄', dg_beomeo: '🏙️', dg_duryu: '🗼', dg_seongseo: '🛣️', hw_dg_gj: '🛣️', hw_dg_namwon: '🛣️', hw_dg_geochang: '🛣️', hw_dg_end: '🏙️', bs_seomyeon: '🏙️', bs_nampo: '🐟', bs_gwangan: '🌉', bs_haeundae: '🏖️', bs_centum: '🏬', bs_sasang: '🛣️', hw_bs_gj: '🛣️', hw_bs_suncheon: '🔀', hw_bs_jinju: '🛣️', hw_bs_changwon: '🛣️', hw_bs_end: '🏙️', hw_dj_jc: '🔀', hw_dj_cheongju: '🛣️', hw_dj_end: '🏙️', parking: '🅿️', country: '🌾', underpass: '🚇', station: '🚂', ugparking: '🅿️' };
  $('#map-spawns').innerHTML = `<p class="muted" style="margin:0 0 6px">${dist.ko} · ${dist.desc}</p>` + keys.map((k) => `<button class="spawn ${S.world.spawn === k ? 'sel' : ''}" data-s="${k}"><span>${icons[k] || '📍'}</span>${W.spawns[k].label}</button>`).join('');
  $$('#map-spawns .spawn').forEach((b) => b.onclick = () => { S.world.spawn = b.dataset.s; save(); renderMap(); });
  const hr = $('#map-hour');
  hr.value = S.world.hour;
  const lab = () => { const h = Number(hr.value); $('#map-hour-l').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')} ${h < 5 ? '밤' : h < 6.5 ? '새벽' : h < 11 ? '아침' : h < 17 ? '낮' : h < 19.5 ? '일몰' : '밤'}`; };
  lab();
  hr.oninput = () => { S.settings.realTime = false; S.world.hour = Number(hr.value); lab(); app.setTimeWeather(S.world.hour, S.world.weather); };
  { const pr = $('#map-time-presets'); if (pr && !pr.querySelector('[data-now]')) { const b = document.createElement('button'); b.dataset.now = '1'; b.textContent = '🕒 지금 시각'; pr.prepend(b); }
    const bn = pr && pr.querySelector('[data-now]'); if (bn) { bn.classList.toggle('sel', S.settings.realTime !== false); bn.onclick = () => { S.settings.realTime = true; const d = new Date(); S.world.hour = d.getHours() + d.getMinutes() / 60; hr.value = S.world.hour; lab(); app.setTimeWeather(S.world.hour, S.world.weather); save(); renderMap(); }; } }
  $$('#map-time-presets button:not([data-now])').forEach((b) => b.onclick = () => { S.settings.realTime = false; hr.value = b.dataset.h; S.world.hour = Number(b.dataset.h); lab(); app.setTimeWeather(S.world.hour, S.world.weather); save(); });
  $('#map-weather').innerHTML = WEATHER_LIST.map((w) => `<button class="${S.world.weather === w.id ? 'sel' : ''}" data-w="${w.id}">${{ clear: '☀️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', snow: '❄️', fog: '🌫️' }[w.id]} ${w.name}</button>`).join('');
  $$('#map-weather button').forEach((b) => b.onclick = () => { S.world.weather = b.dataset.w; save(); app.setTimeWeather(S.world.hour, S.world.weather); renderMap(); });
  { const cur = S.settings.season || 'summer', el = $('#map-season'); // 계절: 가로수 잎 색 · 겨울 가지 (나무를 다시 심어야 해서 새로 열어요)
    if (el) { el.innerHTML = [['real', '📅 오늘 계절'], ['spring', '🌸 봄'], ['summer', '🌳 여름'], ['autumn', '🍁 가을'], ['winter', '🌲 겨울']].map(([k, n]) => `<button data-sn="${k}" class="${k === cur ? 'sel' : ''}">${n}</button>`).join('');
      $$('button', el).forEach((b) => b.onclick = () => { if (b.dataset.sn === cur) return; S.settings.season = b.dataset.sn; save(); renderMap(); setTimeout(() => location.reload(), 350); }); } }
  $('#map-go').textContent = app.inGame() ? '이 위치로 이동' : '확인';
  $('#map-go').onclick = () => { save(); if (app.inGame()) app.teleport(S.world.spawn); else show('title'); };
  mapScreen(dist);
}
// ---- 맵 화면: 도시 지도 · 확대/이동 · 지하철 실시간 ----
const MS = { city: null, cx: 0, cz: 0, sc: 0, timer: 0, sub: true, pl: true, sel: null, loading: false };
const CITY_NAME = { gwangju: '광주광역시', seoul: '서울특별시', daejeon: '대전광역시', busan: '부산광역시', daegu: '대구광역시', incheon: '인천광역시', jeju: '제주특별자치도', ulsan: '울산', changwon: '창원', jeonju: '전주', cheongju: '청주', suwon: '수원', pohang: '포항', gangneung: '강릉', chuncheon: '춘천', mokpo: '목포', yeosu: '여수', suncheon: '순천', gyeongju: '경주', sejong: '세종', cheonan: '천안', wonju: '원주', andong: '안동', gunsan: '군산', jinju: '진주', gumi: '구미', pyeongtaek: '평택', sokcho: '속초', seogwipo: '서귀포', naju: '나주', damyang: '담양', hwasun: '화순', jangseong: '장성', gwangyang: '광양', muan: '무안 남악', jeongeup: '정읍', iksan: '익산', namwon: '남원', seongnam: '성남 분당·판교', goyang: '고양 일산', yongin: '용인', ansan: '안산', uijeongbu: '의정부', dongtan: '화성 동탄', chungju: '충주', asan: '아산', seosan: '서산', gongju: '공주', gimcheon: '김천', geoje: '거제', tongyeong: '통영', yangsan: '양산', donghae: '동해', gokseong: '곡성', gurye: '구례', goheung: '고흥', boseong: '보성', jangheung: '장흥', gangjin: '강진', haenam: '해남', yeongam: '영암', muaneup: '무안읍', hampyeong: '함평', yeonggwang: '영광', wando: '완도', jindo: '진도', wanju: '완주', gimje: '김제', buan: '부안', gochang: '고창', imsil: '임실', sunchang: '순창', jinan: '진안', muju: '무주', jangsu: '장수', sacheon: '사천', miryang: '밀양', geochang: '거창', hamyang: '함양', sancheong: '산청', hadong: '하동', namhae: '남해', goseonggn: '경남 고성', haman: '함안', changnyeong: '창녕', hapcheon: '합천', uiryeong: '의령', yeongju: '영주', yeongcheon: '영천', sangju: '상주', mungyeong: '문경', gyeongsan: '경산', chilgok: '칠곡 왜관', uiseong: '의성', cheongsong: '청송', yeongyang: '영양', yeongdeok: '영덕', uljin: '울진', bonghwa: '봉화', yecheon: '예천', seongju: '성주', goryeong: '고령', cheongdo: '청도', gunwi: '군위', jecheon: '제천', eumseong: '음성', jincheon: '진천', goesan: '괴산', jeungpyeong: '증평', boeun: '보은', okcheon: '옥천', yeongdong: '영동', danyang: '단양', nonsan: '논산', boryeong: '보령', dangjin: '당진', hongseong: '홍성', yesan: '예산', taean: '태안', seocheon: '서천', buyeo: '부여', cheongyang: '청양', geumsan: '금산', gyeryong: '계룡', samcheok: '삼척', taebaek: '태백', hongcheon: '홍천', hoengseong: '횡성', yeongwol: '영월', pyeongchang: '평창', jeongseon: '정선', cheorwon: '철원', hwacheon: '화천', yanggu: '양구', inje: '인제', goseonggw: '강원 고성', yangyang: '양양', bucheon: '부천', anyang: '안양', gwangmyeong: '광명', siheung: '시흥', gunpo: '군포', hanam: '하남', guri: '구리', namyangju: '남양주', paju: '파주', gimpocity: '김포 시내', yangju: '양주', dongducheon: '동두천', pocheon: '포천', gapyeong: '가평', yangpyeong: '양평', yeoju: '여주', icheon: '이천', gwangjugg: '경기 광주', anseong: '안성', osan: '오산', yeoncheon: '연천', ganghwa: '강화', gijang: '부산 기장', xhwy: '고속도로 (광주 ↔ 서울 · 대전 · 부산 · 대구 · 인천)' };
function mapScreen(dist) {
  const W = app.W, cv = $('#map-canvas');
  const city = ['seoul', 'daejeon', 'busan', 'daegu', 'incheon', 'jeju', 'ulsan', 'changwon', 'jeonju', 'cheongju', 'suwon', 'pohang', 'gangneung', 'chuncheon', 'mokpo', 'yeosu', 'suncheon', 'gyeongju', 'sejong', 'cheonan', 'wonju', 'andong', 'gunsan', 'jinju', 'gumi', 'pyeongtaek', 'sokcho', 'seogwipo', 'naju', 'damyang', 'hwasun', 'jangseong', 'gwangyang', 'muan', 'jeongeup', 'iksan', 'namwon', 'seongnam', 'goyang', 'yongin', 'ansan', 'uijeongbu', 'dongtan', 'chungju', 'asan', 'seosan', 'gongju', 'gimcheon', 'geoje', 'tongyeong', 'yangsan', 'donghae', 'gokseong', 'gurye', 'goheung', 'boseong', 'jangheung', 'gangjin', 'haenam', 'yeongam', 'muaneup', 'hampyeong', 'yeonggwang', 'wando', 'jindo', 'wanju', 'gimje', 'buan', 'gochang', 'imsil', 'sunchang', 'jinan', 'muju', 'jangsu', 'sacheon', 'miryang', 'geochang', 'hamyang', 'sancheong', 'hadong', 'namhae', 'goseonggn', 'haman', 'changnyeong', 'hapcheon', 'uiryeong', 'yeongju', 'yeongcheon', 'sangju', 'mungyeong', 'gyeongsan', 'chilgok', 'uiseong', 'cheongsong', 'yeongyang', 'yeongdeok', 'uljin', 'bonghwa', 'yecheon', 'seongju', 'goryeong', 'cheongdo', 'gunwi', 'jecheon', 'eumseong', 'jincheon', 'goesan', 'jeungpyeong', 'boeun', 'okcheon', 'yeongdong', 'danyang', 'nonsan', 'boryeong', 'dangjin', 'hongseong', 'yesan', 'taean', 'seocheon', 'buyeo', 'cheongyang', 'geumsan', 'gyeryong', 'samcheok', 'taebaek', 'hongcheon', 'hoengseong', 'yeongwol', 'pyeongchang', 'jeongseon', 'cheorwon', 'hwacheon', 'yanggu', 'inje', 'goseonggw', 'yangyang', 'bucheon', 'anyang', 'gwangmyeong', 'siheung', 'gunpo', 'hanam', 'guri', 'namyangju', 'paju', 'gimpocity', 'yangju', 'dongducheon', 'pocheon', 'gapyeong', 'yangpyeong', 'yeoju', 'icheon', 'gwangjugg', 'anseong', 'osan', 'yeoncheon', 'ganghwa', 'gijang', 'xhwy'].includes(dist.id) ? dist.id : 'gwangju';
  const fit = () => { const v = mapView(cv, undefined, undefined, 0, cityBox(MS.city)); MS.cx = v.cx; MS.cz = v.cz; MS.sc = v.sc; };
  if (MS.city !== city) { MS.city = city; MS.sel = null; fit(); }
  $('#map-title').textContent = '맵 선택 · ' + CITY_NAME[city];
  const needLoad = ['seoul', 'daejeon', 'busan', 'daegu', 'incheon', 'jeju', 'ulsan', 'changwon', 'jeonju', 'cheongju', 'suwon', 'pohang', 'gangneung', 'chuncheon', 'mokpo', 'yeosu', 'suncheon', 'gyeongju', 'sejong', 'cheonan', 'wonju', 'andong', 'gunsan', 'jinju', 'gumi', 'pyeongtaek', 'sokcho', 'seogwipo', 'naju', 'damyang', 'hwasun', 'jangseong', 'gwangyang', 'muan', 'jeongeup', 'iksan', 'namwon', 'seongnam', 'goyang', 'yongin', 'ansan', 'uijeongbu', 'dongtan', 'chungju', 'asan', 'seosan', 'gongju', 'gimcheon', 'geoje', 'tongyeong', 'yangsan', 'donghae', 'gokseong', 'gurye', 'goheung', 'boseong', 'jangheung', 'gangjin', 'haenam', 'yeongam', 'muaneup', 'hampyeong', 'yeonggwang', 'wando', 'jindo', 'wanju', 'gimje', 'buan', 'gochang', 'imsil', 'sunchang', 'jinan', 'muju', 'jangsu', 'sacheon', 'miryang', 'geochang', 'hamyang', 'sancheong', 'hadong', 'namhae', 'goseonggn', 'haman', 'changnyeong', 'hapcheon', 'uiryeong', 'yeongju', 'yeongcheon', 'sangju', 'mungyeong', 'gyeongsan', 'chilgok', 'uiseong', 'cheongsong', 'yeongyang', 'yeongdeok', 'uljin', 'bonghwa', 'yecheon', 'seongju', 'goryeong', 'cheongdo', 'gunwi', 'jecheon', 'eumseong', 'jincheon', 'goesan', 'jeungpyeong', 'boeun', 'okcheon', 'yeongdong', 'danyang', 'nonsan', 'boryeong', 'dangjin', 'hongseong', 'yesan', 'taean', 'seocheon', 'buyeo', 'cheongyang', 'geumsan', 'gyeryong', 'samcheok', 'taebaek', 'hongcheon', 'hoengseong', 'yeongwol', 'pyeongchang', 'jeongseon', 'cheorwon', 'hwacheon', 'yanggu', 'inje', 'goseonggw', 'yangyang', 'bucheon', 'anyang', 'gwangmyeong', 'siheung', 'gunpo', 'hanam', 'guri', 'namyangju', 'paju', 'gimpocity', 'yangju', 'dongducheon', 'pocheon', 'gapyeong', 'yangpyeong', 'yeoju', 'icheon', 'gwangjugg', 'anseong', 'osan', 'yeoncheon', 'ganghwa', 'gijang'].includes(city) && W.ensureRegion && !(W.regionLoaded && W.regionLoaded(city));
  const ld = $('#map-load');
  if (needLoad && !MS.loading) {
    MS.loading = true; ld.textContent = `🗺️ ${CITY_NAME[city]} 지도를 받는 중…`; ld.classList.remove('hidden');
    W.ensureRegion(city).then((ok) => { MS.loading = false; ld.classList.add('hidden'); if (!ok) toastMap('지도를 받지 못했어요. 잠시 뒤 다시 해 주세요.'); if (current === 'map') { if (MS.city === city) fit(); draw(); } });
  } else if (!needLoad) ld.classList.add('hidden');
  const subCity = city === 'xhwy' ? null : city;
  const draw = () => {
    if (current !== 'map') return;
    const v = mapView(cv, MS.cx, MS.cz, MS.sc);
    const L = { spawn: S.world.spawn, names: true, places: MS.pl, subway: MS.sub ? (subCity || true) : false };
    drawCityMap(cv, v, L);
    const info = $('#map-info');
    const lines = SUBWAY.lines.filter((x) => !subCity || x.city === subCity);
    if (MS.sel) {
      const { L: SL, i } = MS.sel, st = SL.st[i];
      const arr = nextArrivals(SL, i).map((a) => `${a.end} 방면 <b>${a.sec < 40 ? '곧 도착' : Math.ceil(a.sec / 60) + '분 후'}</b>`).join(' · ');
      info.innerHTML = `<span class="ln" style="background:${SL.color}">${SL.name}</span><b>${st.name}역</b> — ${arr} <small class="muted">(시간표 기준)</small>`;
    } else if (lines.length && MS.sub) {
      info.innerHTML = `🚇 지금 달리는 열차 <b>${L.trainCount || 0}</b>대 · ` + lines.filter((x, k, a) => a.findIndex((y) => y.name === x.name) === k).slice(0, 14).map((x) => `<span class="ln" style="background:${x.color}">${x.name}</span>`).join('') + ' <small class="muted">· 역을 누르면 도착 정보</small>';
    } else info.innerHTML = '<small class="muted">휠 · ＋/－ 로 확대, 끌어서 이동</small>';
  };
  MS.draw = draw;
  draw();
  clearInterval(MS.timer);
  MS.timer = setInterval(() => { if (current !== 'map') { clearInterval(MS.timer); return; } draw(); }, 1000);
  // 확대 · 이동
  const zoom = (f, px, py) => {
    const v = mapView(cv, MS.cx, MS.cz, MS.sc);
    const r = cv.getBoundingClientRect();
    const ax = px === undefined ? cv.width / 2 : ((px - r.left) / r.width) * cv.width, ay = py === undefined ? cv.height / 2 : ((py - r.top) / r.height) * cv.height;
    const wpt = v.toWorld(ax, ay);
    const fitSc = mapView(cv, undefined, undefined, 0, cityBox(MS.city)).sc;
    MS.sc = clamp(MS.sc * f, Math.min(fitSc, 0.004) * 0.8, 3);
    MS.cx = wpt.x + (ax - cv.width / 2) / MS.sc; MS.cz = wpt.z + (ay - cv.height / 2) / MS.sc;
    draw();
  };
  $('#map-zin').onclick = () => zoom(1.6);
  $('#map-zout').onclick = () => zoom(1 / 1.6);
  $('#map-zfit').onclick = () => { fit(); draw(); };
  $('#map-l-sub').classList.toggle('sel', MS.sub); $('#map-l-pl').classList.toggle('sel', MS.pl);
  $('#map-l-sub').onclick = () => { MS.sub = !MS.sub; MS.sel = null; $('#map-l-sub').classList.toggle('sel', MS.sub); draw(); };
  $('#map-l-pl').onclick = () => { MS.pl = !MS.pl; $('#map-l-pl').classList.toggle('sel', MS.pl); draw(); };
  cv.onwheel = (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX, e.clientY); };
  let drag = null;
  cv.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, cx: MS.cx, cz: MS.cz, moved: false }; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => {
    if (!drag) return;
    const r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    MS.cx = drag.cx + dx / MS.sc; MS.cz = drag.cz + dy / MS.sc; draw();
  };
  cv.onpointerup = (e) => {
    const d = drag; drag = null; if (!d || d.moved) return;
    // 역 누르기 → 다음 열차
    const r = cv.getBoundingClientRect(), k = cv.width / r.width;
    const v = mapView(cv, MS.cx, MS.cz, MS.sc);
    const px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
    let best = null, bd = 14 * 14;
    if (MS.sub) for (const L of SUBWAY.lines) L.st.forEach((st, i) => { const dd = (v.X(st.x) - px) ** 2 + (v.Y(st.z) - py) ** 2; if (dd < bd) { bd = dd; best = { L, i }; } });
    MS.sel = best; draw();
  };
}
function toastMap(t) { const i = $('#map-info'); if (i) i.textContent = t; }
export function drawWorldMap(cv, W, spawnKey, player, extra = {}) {
  drawCityMap(cv, mapView(cv), { spawn: spawnKey, player, names: true, ...extra });
}

// ===== 캐릭터 =====
function renderChar() {
  if (!preview) preview = new Preview();
  preview.mount($('#char-pv'));
  preview.showAvatar(S.avatar);
  const names = { skin: '피부', hair: '머리 색', style: '머리 모양', top: '윗옷', bottom: '바지' };
  $('#char-opts').innerHTML = Object.keys(names).map((k) => `<div class="copt"><h3>${names[k]}</h3><div class="${k === 'style' ? 'opts' : 'swatches'}">${AVATAR_OPTS[k].map((v) => k === 'style' ? `<button class="${S.avatar.style === v[0] ? 'sel' : ''}" data-k="style" data-v="${v[0]}"><b>${v[1]}</b></button>` : `<button class="sw ${S.avatar[k] === v ? 'sel' : ''}" data-k="${k}" data-v="${v}" style="background:${v}"></button>`).join('')}</div></div>`).join('') + '<p class="muted">차에서 내려 걸을 때(E)와 차고·시작 화면에 이 캐릭터가 나와요.</p>';
  $$('#char-opts [data-k]').forEach((b) => b.onclick = () => { S.avatar[b.dataset.k] = b.dataset.v; save(); app.onAvatarChanged?.(); renderChar(); });
}
// ===== 일일 퀘스트 =====
function renderQuest() {
  const Q = ensureQuests(S);
  $('#q-left').textContent = `⏱️ ${timeLeft()} 남음`;
  $('#q-list').innerHTML = Q.list.map((q, i) => `<div class="qrow"><div><b>${q.t}</b><div class="rw">보상 ${won(q.reward * 3)}</div></div>
    <button data-i="${i}" class="${q.done && !q.claimed ? 'primary' : ''}" ${!q.done || q.claimed ? 'disabled' : ''}>${q.claimed ? '받음 ✓' : q.done ? '보상 받기' : `${q.prog} / ${q.goal}${q.unit}`}</button>
    <div class="qbar"><i style="width:${Math.round((q.prog / q.goal) * 100)}%"></i></div></div>`).join('');
  $$('#q-list button[data-i]').forEach((b) => b.onclick = () => { const q = Q.list[Number(b.dataset.i)]; if (!q.done || q.claimed) return; q.claimed = true; S.money += q.reward * 3; save(); app.audio?.coin(); renderQuest(); });
}

// ===================== 구성 (튜닝 설정) =====================
// 최고속력 · 최대 브레이크 · 최대토크 / 기어 변속 · 클러치 임계 값 / 니트로 · 터보 · 컷리미터 · 팝콘배기
const cfgBase = (spec) => String(spec.id).replace(/_(cng|diesel)$/, '');
export function cfgDefaults(spec, own) {
  const sim = new VehicleSim(BY_ID[cfgBase(spec)] || spec, { ...(own || {}), cfg: null });
  return { vmax: sim.def.vmax, brake: sim.def.brake, torque: sim.def.torque, shiftAt: 0.9, clutchAt: 0.5, nitro: !!(BY_ID[cfgBase(spec)] || spec).thrust, turbo: false, limiter: false, popcorn: false };
}
function cfgGet(spec, own) {
  const owned = own && S.owned.includes(own);
  return (owned ? own.cfg : S.cfgBy && S.cfgBy[cfgBase(spec)]) || null;
}
function cfgSet(spec, own, c) {
  if (own && S.owned.includes(own)) { if (c) own.cfg = c; else delete own.cfg; }
  else { S.cfgBy = S.cfgBy || {}; if (c) S.cfgBy[cfgBase(spec)] = c; else delete S.cfgBy[cfgBase(spec)]; }
}
export function renderConfig(box, spec, own, { onClose, onSaved } = {}) {
  const D = cfgDefaults(spec, own), bus = spec.type === 'bus', ev = !!spec.ev;
  let C = { ...D, ...(cfgGet(spec, own) || {}) };
  const R = {
    vmax: [Math.round(D.vmax * 0.5 / 5) * 5, bus ? 160 : Math.min(420, Math.round(D.vmax * 1.6 / 5) * 5), 5],
    brake: [Math.round(D.brake * 0.5 / 100) * 100, Math.round(D.brake * 2 / 100) * 100, bus ? 1000 : 500],
    torque: [Math.round(D.torque * 0.5 / 10) * 10, Math.round(D.torque * 2.5 / 10) * 10, bus ? 50 : 10],
  };
  const fix = () => { for (const k in R) C[k] = clamp(Math.round(C[k] / R[k][2]) * R[k][2], R[k][0], R[k][1]); C.shiftAt = clamp(+C.shiftAt, 0.5, 0.95); C.clutchAt = clamp(+C.clutchAt, 0.1, 0.9); };
  const TOG = [['nitro', spec.thrust ? '추진기' : '니트로', spec.thrust ? '뒤쪽 추진기(압축공기)를 뿜어 순간 가속 — 버튼(🚀 · 오른쪽 Shift)' : '버튼(NOS · 오른쪽 Shift)을 누르는 동안 힘 · 최고속도 UP, 배기구 불꽃', false], ['turbo', '터보', '밟으면 천천히 차오르는 힘 + 휘이잉 · 발 떼면 피슉', ev], ['limiter', '컷리미터', '레드존에서 연료를 끊었다 붙였다 "타타타탁"', ev], ['popcorn', '팝콘배기', '높은 회전에서 발을 떼면 "타닥타닥" + 불꽃', ev]];
  const num = (k, label, unit) => `<div class="cf-num"><span>${label}${unit ? ` <small>${unit}</small>` : ''}</span><div><button data-d="-1" data-k="${k}">−</button><b data-v="${k}"></b><button data-d="1" data-k="${k}">＋</button></div><input type="range" data-r="${k}" min="${R[k][0]}" max="${R[k][1]}" step="${R[k][2]}"><em>기본 ${D[k].toLocaleString()}</em></div>`;
  box.innerHTML = `<div class="cf-card">
    <div class="cf-head">CONFIGURATIONS · 구성 <small>${vehTitle(BY_ID[cfgBase(spec)] || spec)}</small></div>
    <div class="cf-grid">
      <div class="cf-left">
        <div class="cf-nums">${num('vmax', '최고속력', 'km/h')}${num('brake', '최대 브레이크', 'N')}${num('torque', '최대토크', 'Nm')}</div>
        <div class="cf-sl"><label>기어 변속 임계 값 <b data-v="shiftAt"></b></label><input type="range" data-r="shiftAt" min="0.5" max="0.95" step="0.01"><small>CLAMPED .50 – .95 · 레드존의 몇 %에서 윗단으로 바꿀지 (세게 밟을 때). 높을수록 끝까지 땡겨요${spec.manual ? ' · 이 차는 수동이라 자율주행 때만 적용' : ''}</small></div>
        <div class="cf-sl"><label>클러치 임계 값 <b data-v="clutchAt"></b></label><input type="range" data-r="clutchAt" min="0.1" max="0.9" step="0.01"><small>CLAMPED .10 – .90 · 클러치 페달을 어디까지 떼면 물리기 시작하는지 (수동)${spec.manual ? '' : ' · 이 차는 자동이에요'}</small></div>
      </div>
      <div class="cf-tog">${TOG.map(([k, n, d, dis]) => `<label class="${dis ? 'dis' : ''}"><input type="checkbox" data-t="${k}" ${dis ? 'disabled' : ''}><i></i><span><b>${n}</b><small>${dis ? '전기차는 쓸 수 없어요' : d}</small></span></label>`).join('')}</div>
    </div>
    <div class="cf-btns"><button class="cf-save">저장</button><button class="cf-load">불러오기</button><button class="cf-back">돌아가기</button><button class="cf-reset">초기화</button></div>
  </div>`;
  const draw = () => {
    fix();
    for (const k of ['vmax', 'brake', 'torque']) { $(`[data-v="${k}"]`, box).textContent = C[k].toLocaleString(); $(`[data-r="${k}"]`, box).value = C[k]; }
    for (const k of ['shiftAt', 'clutchAt']) { $(`[data-v="${k}"]`, box).textContent = (+C[k]).toFixed(2); $(`[data-r="${k}"]`, box).value = C[k]; }
    for (const [k, , , dis] of TOG) $(`[data-t="${k}"]`, box).checked = !!C[k] && !dis;
  };
  let hold = null;
  $$('[data-d]', box).forEach((b) => {
    const step = () => { const k = b.dataset.k; C[k] += R[k][2] * Number(b.dataset.d); draw(); };
    b.onpointerdown = (e) => { e.preventDefault(); step(); let n = 0; hold = setInterval(() => { if (++n > 3) step(); }, 90); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearInterval(hold);
  });
  $$('[data-r]', box).forEach((r) => r.oninput = () => { C[r.dataset.r] = Number(r.value); draw(); });
  $$('[data-t]', box).forEach((t) => t.onchange = () => { C[t.dataset.t] = t.checked; });
  $('.cf-save', box).onclick = () => {
    fix();
    const same = Object.keys(D).every((k) => C[k] === D[k]);
    cfgSet(spec, own, same ? null : { ...C });
    // 다른 차에도 불러올 수 있게 비율로 기억
    S.cfgPreset = { vmaxR: C.vmax / D.vmax, brakeR: C.brake / D.brake, torqueR: C.torque / D.torque, shiftAt: C.shiftAt, clutchAt: C.clutchAt, nitro: C.nitro, turbo: C.turbo, limiter: C.limiter, popcorn: C.popcorn };
    save(); app.audio?.coin?.(); toast('💾 구성을 저장했어요', 'good', 1800);
    if (onSaved) onSaved();
  };
  $('.cf-load', box).onclick = () => {
    const P = S.cfgPreset;
    if (!P) { toast('저장해 둔 구성이 아직 없어요'); return; }
    C = { ...C, vmax: D.vmax * P.vmaxR, brake: D.brake * P.brakeR, torque: D.torque * P.torqueR, shiftAt: P.shiftAt, clutchAt: P.clutchAt, nitro: P.nitro, turbo: P.turbo, limiter: P.limiter, popcorn: P.popcorn };
    draw(); toast('📂 마지막에 저장한 구성을 불러왔어요 (저장을 눌러야 적용)', 'info', 2400);
  };
  $('.cf-back', box).onclick = () => onClose && onClose();
  $('.cf-reset', box).onclick = () => { C = { ...D }; draw(); toast('초기화했어요 (저장을 눌러야 적용)', 'info', 1800); };
  draw();
}

// ===== 계정 (로그인 · 회원가입) =====
let acctTab = 'in';
const toast = (...a) => app && app.toast && app.toast(...a);
// 👑 이 기기에서 관리자 켜기 (로그인 서버에 못 닿을 때 — Claude 앱 안 등)
function admDevBox(box) {
  const d = document.createElement('div'); d.className = 'adm-dev';
  if (deviceAdminOn()) {
    d.innerHTML = `<b>👑 이 기기는 관리자예요</b><small>돈 무제한 · 👑 관리자 버튼(운전 중 위쪽)으로 무엇이든 바꿀 수 있어요</small><button id="adm-off" class="ghost">이 기기 관리자 끄기</button>`;
    box.appendChild(d); $('#adm-off', d).onclick = () => { deviceAdminOff(); toast('관리자를 껐어요'); renderAcct(); };
  } else {
    d.innerHTML = `<b>👑 이 기기에서 관리자 켜기</b><small>로그인이 안 되는 곳(Claude 앱 안)에서도 관리자로 쓰려면 관리자 <b>아이디</b>를 적어요. 비밀번호는 적지 마세요.</small><div class="row"><input id="adm-id" autocapitalize="off" spellcheck="false" maxlength="60" placeholder="관리자 아이디"><button id="adm-go" class="primary">켜기</button></div><div class="err" id="adm-err"></div>`;
    box.appendChild(d);
    const go = async () => { const ok = await deviceAdmin($('#adm-id', d).value); if (ok) { toast('👑 이 기기를 관리자로 기억했어요! 돈 무제한', 'good', 3200); refreshMoney(); renderAcct(); } else $('#adm-err', d).textContent = '관리자 아이디가 아니에요'; };
    $('#adm-go', d).onclick = go; $('#adm-id', d).onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }
}
function renderAcct() { renderAcct0(); const box = $('#acct-body'); if (box && !(FB.user && FB.admin) && FB.status !== 'off' && FB.status !== 'loading') admDevBox(box); }
function renderAcct0() {
  const box = $('#acct-body');
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  if (!fbConfigured()) {
    box.innerHTML = '<p>로그인 서버가 아직 연결되지 않았어요. 지금은 이 기기에만 저장돼요.</p><p class="muted">저장 코드(설정 → 저장 옮기기)로 다른 기기에 옮길 수 있어요.</p>';
    return;
  }
  if (FB.status === 'off' || FB.status === 'loading') {
    box.innerHTML = '<p>서버에 연결하는 중…</p>';
    fbInit().then(() => { if (current === 'acct') renderAcct(); });
    return;
  }
  if (FB.status === 'error') {
    box.innerHTML = `<p>⚠️ ${esc(FB.err || '서버에 연결할 수 없어요')}</p><p class="muted">인터넷 연결을 확인해 주세요. 혼자 하기는 그대로 돼요.</p>`;
    return;
  }
  if (FB.user) {
    box.innerHTML = `<div class="me"><span style="font-size:34px">🧑‍✈️</span><div><b></b><small>아이디: <span id="ac-id"></span>${isAdmin() ? ' · <b style="color:#ffd23f">👑 관리자</b>' : ''}</small><small>☁️ 돈 · 차고 · 기록이 계정에 저장돼요</small></div></div>
      <label>닉네임 바꾸기</label><input id="ac-nick" maxlength="12">
      <button id="ac-save" style="width:100%;margin-top:8px">닉네임 저장</button>
      <button id="ac-mp" class="primary big" style="width:100%;margin-top:14px">👥 멀티플레이 하러 가기</button>
      <button id="ac-out" style="width:100%;margin-top:8px">로그아웃</button>`;
    $('.me b', box).textContent = FB.nick || FB.id;
    $('#ac-id').textContent = FB.id;
    $('#ac-nick').value = FB.nick || '';
    $('#ac-save').onclick = async () => { await setNick($('#ac-nick').value); toast('닉네임을 바꿨어요', 'good'); renderAcct(); };
    $('#ac-mp').onclick = () => show('mp');
    $('#ac-out').onclick = async () => { if (app.mp && app.mp.active) { await app.mp.leave(); $('#mpbox').textContent = ''; $('#qchat').classList.add('hidden'); } await signOut(); toast('로그아웃했어요'); renderAcct(); };
    return;
  }
  const up = acctTab === 'up';
  box.innerHTML = `<div class="tabs"><button data-t="in" class="${up ? '' : 'sel'}">로그인</button><button data-t="up" class="${up ? 'sel' : ''}">회원가입</button></div>
    <label>아이디 (영어 소문자 · 숫자 3~16자) 또는 이메일</label><input id="ac-id" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="60">
    <label>비밀번호 (6자 이상)</label><input id="ac-pw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" maxlength="64">
    ${up ? '<label>비밀번호 한 번 더</label><input id="ac-pw2" type="password" autocomplete="new-password" maxlength="64"><label>닉네임 (게임에서 보이는 이름)</label><input id="ac-nick" maxlength="12">' : ''}
    <div class="err" id="ac-err"></div>
    <button id="ac-go" class="primary big" style="width:100%">${up ? '가입하고 시작하기' : '로그인'}</button>
    <p class="muted" style="font-size:12px;margin-top:10px">${up ? '이메일은 필요 없어요. 비밀번호는 잊지 않게 따로 적어 두세요. 지금 이 기기의 돈 · 차고가 새 계정으로 옮겨져요.' : '로그인하면 다른 기기에서도 내 차고 · 돈 그대로 이어서 할 수 있어요.'}</p>`;
  $$('.tabs button', box).forEach((b) => b.onclick = () => { acctTab = b.dataset.t; renderAcct(); });
  if (up) $('#ac-nick').value = S.mp.name;
  const go = async () => {
    const err = $('#ac-err'), btn = $('#ac-go');
    err.textContent = ''; btn.disabled = true;
    try {
      if (up) {
        if ($('#ac-pw').value !== $('#ac-pw2').value) throw new Error('비밀번호 두 개가 달라요.');
        await signUp($('#ac-id').value, $('#ac-pw').value, $('#ac-nick').value);
        acctTab = 'in'; toast('🎉 가입했어요! 이제 계정에 저장돼요', 'good', 3000);
      } else {
        await signIn($('#ac-id').value, $('#ac-pw').value);
        toast('☁️ 로그인했어요', 'good');
      }
      renderAcct();
    } catch (e) { err.textContent = e.message; }
    btn.disabled = false;
  };
  $('#ac-go').onclick = go;
  $$('input', box).forEach((i) => i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
}
FB.onChange.add(() => { if (current === 'acct') renderAcct(); if (current === 'title') RENDER.title(); if (current === 'mp') renderMp(); });

// ===== 멀티플레이 =====
function renderMp() {
  const mp = app.mp;
  $('#mp-name').value = S.mp.name;
  $('#mp-name').onchange = (e) => { S.mp.name = e.target.value.trim().slice(0, 12) || S.mp.name; save(); if (FB.user) setNick(S.mp.name); };
  const draw = () => {
    $('#mp-ch').innerHTML = [1, 2, 3, 4].map((c) => `<button class="${S.mp.ch === c ? 'sel' : ''}" data-c="${c}">채널 ${c}</button>`).join('');
    $('#mp-code').textContent = typeof S.mp.ch === 'string' ? S.mp.ch : '----';
    $$('#mp-ch button').forEach((b) => b.onclick = async () => { S.mp.ch = Number(b.dataset.c); save(); draw(); await mp.join(S.mp.ch); draw(); });
    const acc = $('#mp-acct');
    if (fbConfigured()) {
      acc.innerHTML = FB.user ? (FB.user.isAnonymous ? '👤 손님으로 들어왔어요 (로그인하면 기록이 계정에 저장돼요)' : `☁️ <b></b> (으)로 로그인됨`) : `🔐 ${mp.guestErr ? mp.guestErr : '손님으로 들어가는 중…'} <button id="mp-login" class="primary" style="margin-left:6px">로그인 · 회원가입</button>`;
      if (FB.user && !FB.user.isAnonymous) $('b', acc).textContent = FB.nick || FB.id; else if ($('#mp-login')) $('#mp-login').onclick = () => show('acct');
      $('#mp-name').disabled = !!(FB.user && !FB.user.isAnonymous);
    } else acc.innerHTML = '';
    const st = { off: '연결 준비 중…', connecting: '서버에 연결하는 중…', login: '로그인하면 채널에 들어갈 수 있어요.', ready: '연결됐어요. 채널을 골라 들어가세요.', joined: `✅ 채널 ${mp.channel}에 접속했어요!`, unavailable: '⚠️ 지금 이 화면에서는 멀티플레이 서버에 연결할 수 없어요. Claude에 로그인한 상태로 이 게임 페이지를 직접 열어 주세요.' }[mp.status] || '';
    $('#mp-status').textContent = st;
    const list = mp.list();
    $('#mp-list').innerHTML = list.length ? list.map((p) => `<div class="route-row"><span class="rno" style="background:${p.me ? '#22bfb0' : '#c2185b'}">${p.me ? '나' : '친구'}</span><span><b class="${p.me ? 'mp-me' : ''}"></b><small>${p.veh}${p.guest ? ' · 초대 손님' : ''}</small></span></div>`).join('') : '<p class="muted">아직 아무도 없어요. 채널에 들어가 보세요!</p>';
    $$('#mp-list b').forEach((b, i) => (b.textContent = list[i].name + (list[i].other ? ' (다른 지도)' : '')));
  };
  // 🔢 우리끼리 방: 새 방(숫자 4개) / 친구 방 번호로 들어가기
  $('#mp-new').onclick = async () => { const code = String(1000 + Math.floor(Math.random() * 9000)); S.mp.ch = code; save(); draw(); await mp.join(code); draw(); toast(`🔢 우리 방 번호 <b>${code}</b> — 친구에게 알려 주세요`, 'good', 5000); };
  $('#mp-enter').onclick = async () => { const code = String($('#mp-codein').value || '').replace(/\D/g, '').slice(0, 4); if (code.length !== 4) return toast('방 번호는 숫자 4개예요', 'bad'); S.mp.ch = code; save(); draw(); await mp.join(code); draw(); toast(`🚪 ${code}번 방에 들어왔어요`, 'good'); };
  $('#mp-codein').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') $('#mp-enter').click(); };
  mp.onList = () => { if (current === 'mp') draw(); };
  draw();
  if (!mp.active) mp.join(S.mp.ch).then(draw);
  $('#mp-go').onclick = async () => {
    S.mp.name = $('#mp-name').value.trim().slice(0, 12) || S.mp.name; save();
    if (!mp.active) await mp.join(S.mp.ch);
    if (!mp.active && mp.status === 'login') { show('acct'); return; }
    if (!mp.active) return modal('<h3>연결할 수 없어요</h3><p>멀티플레이는 Claude에 로그인한 상태로 이 게임 페이지를 열었을 때만 쓸 수 있어요. 혼자서 자유 주행은 그대로 할 수 있어요!</p>');
    app.startMode('free', {});
  };
  $('#mp-race').onclick = async () => {
    S.mp.name = $('#mp-name').value.trim().slice(0, 12) || S.mp.name; save();
    if (!mp.active) await mp.join(S.mp.ch);
    if (!mp.active && mp.status === 'login') { show('acct'); return; }
    if (!mp.active) return modal('<h3>연결할 수 없어요</h3><p>시합은 로그인하고 멀티플레이 채널에 들어가야 할 수 있어요.</p>');
    app.startMode('free', {});
    setTimeout(() => app.openRace(), 700);
  };
  $('#mp-leave').onclick = async () => { await mp.leave(); $('#mpbox').textContent = ''; $('#qchat').classList.add('hidden'); draw(); };
}

// ===== 설정 =====
function renderSettings() {
  const st = S.settings;
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([val, lab]) => `<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${lab}</option>`).join('')}</select>`;
  $('#set-body').innerHTML = `
    <label>교통량 (차 개수) ${sel('st-traffic', [['low', '적음 (50대)'], ['normal', '보통 (130대)'], ['high', '많음 (200대)'], ['jam', '엄청 많음 — 서울처럼 꽉 막힘 (300대)']], st.traffic)}</label>
    <label>보행자 ${sel('st-peds', [['true', '켜기'], ['false', '끄기']], st.peds)}</label>
    <label>그래픽 품질 ${sel('st-quality', [['high', '높음 (그림자·반사)'], ['medium', '보통'], ['low', '낮음 (빠름)']], st.quality)}</label>
    <label>사이드미러 화면 ${sel('st-mirrors', [['true', '켜기'], ['false', '끄기']], st.mirrors)}</label>
    <label>시간 흐름 ${sel('st-time', [['0', '멈춤'], ['1', '실제 시간'], ['30', '빠르게 (1초=30초)'], ['120', '아주 빠르게 (1초=2분)']], st.timeSpeed)}</label>
    <label>소리 크기 <input type="range" id="st-vol" min="0" max="1" step="0.05" value="${st.volume}"></label>
    <label>버스 안내 방송 (음성) ${sel('st-voice', [['true', '켜기'], ['false', '끄기']], st.voice)}</label>
    <label>🧭 버스 내비 자리 ${sel('st-tabnav', [['true', '운전석 태블릿 — 지도 · 회전 안내가 늘 태블릿에 떠요'], ['false', '화면 위 카드']], st.tabNav !== false)}</label>
    <label>📹 깜빡이 카메라 ${sel('st-bcam', [['true', '켜기 — 깜빡이 쪽 뒤가 계기판 · 태블릿에 떠요'], ['false', '끄기']], st.blinkCam !== false)}</label>
    <label>🔔 옆 차 경고음 ${sel('st-bbeep', [['true', '켜기 (삐삐)'], ['false', '끄기']], st.blinkBeep !== false)}</label>
    <label>운전 화면 ${sel('st-hud', [['true', '간단히 — 꼭 필요한 것만 (기본)'], ['false', '자세히 — 모든 정보 보기']], st.hudSimple !== false)}</label>
    <label>화면 핸들·페달·버튼 ${sel('st-pads', [['true', '보이기 (기본)'], ['false', '숨기기 (터치 화면 제외)']], st.pads !== false)}</label>
    <label>🔍 화면 선명도 ${sel('st-sharp', [['false', '보통 (자동 조절)'], ['true', '아주 선명하게 (폰·태블릿 배터리 더 씀)']], !!st.sharp)}</label>
    <label>✨ 화면 효과 (빛 번짐 · 색감, 높음 품질) ${sel('st-fx', [['auto', '자동 (PC 켬 · 폰 끔)'], ['true', '켜기'], ['false', '끄기']], st.fx === undefined ? 'auto' : String(!!st.fx))}</label>
    <label>🧒 어린이 쉬운 운전 ${sel('st-easy', [['false', '끄기'], ['true', '켜기 (최고 60km/h · 자동 긴급 제동 · 벌금 없음)']], !!st.easy)}</label>
    <label>🔊 소리 ${sel('st-mute', [['false', '켜기'], ['true', '끄기 (음소거)']], !!st.mute)}</label>
    <label>버스 요금 (승객 1명당) <span class="fare-in"><input type="number" id="st-fare" min="0" max="100000" step="50" value="${st.busFare ?? 1250}" inputmode="numeric"> 원</span></label>
    <div class="fare-pre">${[[1000, '마을'], [1250, '시내 기본'], [1500, '급행'], [2000, '직행']].map(([v, n]) => `<button type="button" data-fare="${v}">${n} ${v.toLocaleString()}원</button>`).join('')}</div>
    <label>FPS 표시 ${sel('st-fps', [['false', '끄기'], ['true', '켜기']], !!st.fps)}</label>
    <p class="muted">그래픽 품질은 다음에 게임을 열 때 완전히 적용돼요.</p>
    <div class="save-box pad-box">
      <h3>🎮 게임패드 · 레이싱 휠</h3>
      <div id="pad-panel"></div>
    </div>
    <div class="save-box">
      <h3>💾 저장 · 백업</h3>
      <p class="muted">진행 상황은 15초마다, 그리고 메뉴로 나갈 때 자동 저장돼요 (이 기기 저장소 2곳${cloudStatus() === 'on' ? ' + 내 계정' : ''}). 혹시 기록이 사라질 때를 대비해 <b>저장 코드</b>를 복사해 두면 언제든 그대로 되살릴 수 있어요.</p>
      <div class="save-row"><button id="sv-copy">📋 저장 코드 복사</button><button id="sv-load">📥 저장 코드 불러오기</button></div>
      <textarea id="sv-code" rows="3" placeholder="여기에 저장 코드를 붙여 넣고 [저장 코드 불러오기]를 누르세요"></textarea>
      <small id="sv-msg" class="muted"></small>
    </div>`;
  try { if (app.pad && $('#pad-panel')) padPanel($('#pad-panel'), app.pad, (t, k, ms) => app.toast && app.toast(t, k, ms)); } catch (e) { console.warn('컨트롤러 화면', e); }
  $('#sv-copy').onclick = async () => {
    save();
    const code = await exportCode();
    $('#sv-code').value = code;
    let ok = false;
    try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { /* 클립보드 막힘 */ }
    if (!ok) { $('#sv-code').select(); try { ok = document.execCommand('copy'); } catch (e) { ok = false; } }
    $('#sv-msg').textContent = ok ? `✅ 복사했어요 (${(code.length / 1024).toFixed(1)}KB). 메모장 등에 붙여 넣어 보관하세요.` : '아래 칸의 코드를 길게 눌러 직접 복사해 두세요.';
  };
  $('#sv-load').onclick = async () => {
    const code = $('#sv-code').value;
    if (!code.trim()) { $('#sv-msg').textContent = '먼저 저장 코드를 붙여 넣어 주세요.'; return; }
    try {
      await importCode(code);
      app.onSaveLoaded && app.onSaveLoaded(true, '📥 저장 코드로 기록을 되살렸어요');
      $('#sv-msg').textContent = `✅ 불러왔어요 — 돈 ${S.money.toLocaleString()}원, 차 ${S.owned.length}대`;
    } catch (e) { $('#sv-msg').textContent = '❌ ' + (e.message || '불러오지 못했어요'); }
  };
  $$('#set-body [data-fare]').forEach((b) => b.onclick = () => { $('#st-fare').value = b.dataset.fare; });
  $('#set-save').onclick = () => {
    st.traffic = $('#st-traffic').value; st.peds = $('#st-peds').value === 'true'; st.quality = $('#st-quality').value;
    st.mirrors = $('#st-mirrors').value === 'true'; st.timeSpeed = Number($('#st-time').value); st.volume = Number($('#st-vol').value); st.voice = $('#st-voice').value === 'true'; st.pads = $('#st-pads').value === 'true'; st.hudSimple = $('#st-hud').value === 'true'; st.blinkCam = $('#st-bcam').value === 'true'; st.tabNav = $('#st-tabnav').value === 'true'; st.blinkBeep = $('#st-bbeep').value === 'true'; st.fps = $('#st-fps').value === 'true'; st.easy = $('#st-easy').value === 'true'; st.sharp = $('#st-sharp').value === 'true'; { const v = $('#st-fx').value; if (v === 'auto') delete st.fx; else st.fx = v === 'true'; } st.mute = $('#st-mute').value === 'true'; { const f = Math.round(Number($('#st-fare').value)); st.busFare = Number.isFinite(f) ? Math.max(0, Math.min(100000, f)) : 1250; };
    save(); app.applySettings(); show(app.inGame() ? 'pause' : 'title');
  };
}

// ===== 🏭 내 자동차 회사 =====
// ① 회사 세우기 (이름 · 상징) → ② 차 설계 (모양 · 크기 · 엔진 · 힘 · 색 · 값) → ③ 출시: 상점 · 길 위에 내 차가 나오고 팔린 만큼 벌어요
const CC_SHAPES = { circle: '<circle cx="32" cy="32" r="28"/>', shield: '<path d="M32 4 58 12v20c0 14-11 24-26 28C17 56 6 46 6 32V12z"/>', diamond: '<path d="M32 3 61 32 32 61 3 32z"/>', hex: '<path d="M32 3 57 17.5v29L32 61 7 46.5v-29z"/>', wing: '<path d="M2 24c12-6 20-6 30 0 10-6 18-6 30 0-6 14-18 22-30 26C20 46 8 38 2 24z"/>', square: '<rect x="6" y="6" width="52" height="52" rx="11"/>' };
const CC_COLORS = ['#e0483c', '#f08a1c', '#e3bd2f', '#2fa36b', '#1f8fd6', '#2a4fb8', '#7a4cc8', '#d6408f', '#1c1f24', '#8d959c'];
const ccEmblem = (co, size = 56) => `<svg class="cc-emb" width="${size}" height="${size}" viewBox="0 0 64 64"><g fill="${co.color || '#e0483c'}" stroke="rgba(255,255,255,.85)" stroke-width="2.5">${CC_SHAPES[co.shape] || CC_SHAPES.circle}</g><text x="32" y="${co.shape === 'wing' ? 37 : 41}" text-anchor="middle" font-size="${String(co.letter || '').length > 1 ? 21 : 27}" font-weight="900" fill="#fff" font-family="sans-serif">${escH(String(co.letter || 'M').slice(0, 2).toUpperCase())}</text></svg>`;
const escH = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ccEdit = null, ccFound = null;
function renderCarCo() {
  const el = $('#cc-body'); if (!el) return;
  const co = S.carco;
  if (preview) preview.stop();
  // ① 회사 세우기 · 고치기
  if (!co || ccFound) {
    const F = ccFound || (ccFound = { name: '', letter: '', color: CC_COLORS[0], shape: 'circle' });
    el.innerHTML = `<div class="cc-found"><div class="cc-prev" id="cc-fprev"></div>
      <h3>① 회사 이름</h3><input id="cc-name" maxlength="14" placeholder="예: 번개 모터스" value="${escH(F.name)}">
      <h3>② 상징 글자 <small>(한두 글자)</small></h3><input id="cc-letter" maxlength="2" placeholder="예: B" value="${escH(F.letter)}" style="width:90px;text-align:center;font-weight:900">
      <h3>③ 상징 모양</h3><div class="cc-row">${Object.keys(CC_SHAPES).map((k) => `<button class="cc-shape ${F.shape === k ? 'sel' : ''}" data-sh="${k}">${ccEmblem({ ...F, shape: k, letter: F.letter || '?' }, 44)}</button>`).join('')}</div>
      <h3>④ 회사 색</h3><div class="cc-row">${CC_COLORS.map((c) => `<button class="cc-col ${F.color === c ? 'sel' : ''}" data-col="${c}" style="background:${c}"></button>`).join('')}</div>
      <div class="cc-row" style="margin-top:14px">${co ? '<button id="cc-cancel">취소</button>' : ''}<button id="cc-make" class="primary big">${co ? '💾 저장' : '🏭 회사 세우기'}</button></div>
      <p class="muted">진짜 회사 이름 · 상표는 쓰지 말고, 나만의 이름을 지어 주세요.</p></div>`;
    const prev = () => { $('#cc-fprev').innerHTML = ccEmblem({ ...F, letter: F.letter || (F.name || 'M')[0] }, 96) + `<b>${escH(F.name || '우리 회사')}</b>`; };
    prev();
    $('#cc-name').oninput = (e) => { F.name = e.target.value; prev(); };
    $('#cc-letter').oninput = (e) => { F.letter = e.target.value; prev(); };
    $$('#cc-body [data-sh]').forEach((b) => b.onclick = () => { F.shape = b.dataset.sh; renderCarCo(); });
    $$('#cc-body [data-col]').forEach((b) => b.onclick = () => { F.color = b.dataset.col; renderCarCo(); });
    if ($('#cc-cancel')) $('#cc-cancel').onclick = () => { ccFound = null; renderCarCo(); };
    $('#cc-make').onclick = () => {
      const name = F.name.trim() || '우리 모터스';
      S.carco = { ...(co || { models: [], sold: 0, income: 0, seq: 1 }), name, letter: (F.letter.trim() || name[0]).slice(0, 2), color: F.color, shape: F.shape };
      ccFound = null; carcoSync(); save(); app.toast && app.toast(co ? '💾 회사 정보를 바꿨어요' : `🏭 <b>${escH(name)}</b> 설립! 이제 첫 차를 만들어 보세요`, 'good', 3000); renderCarCo();
    };
    return;
  }
  // ② 차 설계
  if (ccEdit) {
    const M = ccEdit; for (const k2 of CC_KEYS) if (k2 !== 'fuel' && !M[k2]) M[k2] = CC_DEF[k2]; if (!M.fuel) M.fuel = M.ev ? 'ev' : 'gas'; if (!M.opts) M.opts = [];
    const isBus = !!(CUSTOM_BODIES[M.body] || {}).bus, busOnly = CUSTOM_BODIES[M.body] && CUSTOM_BODIES[M.body].evOnly;
    if (isBus) { if (!['diesel', 'cng', 'ev', 'fcev'].includes(M.fuel)) M.fuel = 'diesel'; if (busOnly && M.fuel !== 'fcev') M.fuel = 'ev'; } else if (M.fuel === 'cng') M.fuel = 'gas';
    const fuelOK = (id) => isBus ? (busOnly ? ['ev', 'fcev'] : ['diesel', 'cng', 'ev', 'fcev']).includes(id) : id !== 'cng';
    const isE = M.fuel === 'ev' || M.fuel === 'fcev'; if (isE) M.trans = 'red'; else if (M.trans === 'red') M.trans = 'at8'; M.ev = isE;
    const [hlo, hhi] = ccHpRange(M); M.hp = clamp(M.hp || 180, hlo, hhi);
    const q = customCarSpec(M), B = CUSTOM_BODIES;
    if (M.priceAuto) M.price = q.fair;
    const lo = Math.round(q.fair * 0.6 / 100000) * 100000, hi = Math.round(q.fair * 1.7 / 100000) * 100000;
    const tab = M._tab || 'body';
    const grp = (key, title, hint) => `<h3>${title}${hint ? ` <small>${hint}</small>` : ''}</h3><div class="cc-row">${CC[key].filter((x) => key === 'fuel' ? fuelOK(x[0]) : key !== 'trans' || (isE ? x[0] === 'red' : x[0] !== 'red')).map((x) => `<button class="${M[key] === x[0] ? 'sel' : ''}" data-k="${key}" data-v="${x[0]}">${x[1]}${x[2] && !(isBus && key === 'fuel') ? `<small class="cc-pr">${x[2] > 0 ? '+' : ''}${x[2]}만</small>` : ''}</button>`).join('')}</div>`;
    const TABS = isBus ? [['body', '🚌 모양'], ['power', '⚙️ 엔진'], ['inside', '💺 실내'], ['safe', '🛡 안전'], ['opt', '🎁 옵션'], ['sell', '💰 판매']] : [['body', '🚗 모양'], ['power', '⚙️ 엔진'], ['inside', '🎛 실내 · 계기판'], ['ride', '🛞 주행'], ['safe', '🛡 안전'], ['opt', '🎁 옵션'], ['sell', '💰 판매']];
    if (isBus && M._tab === 'ride') M._tab = 'body';
    const sec = {
      body: `<h3>이름</h3><input id="cc-mname" maxlength="12" value="${escH(M.name)}" placeholder="예: 번개 1호">
        <h3>모양 <small>승용차</small></h3><div class="cc-row">${Object.entries(B).filter(([, b]) => !b.bus).map(([k, b]) => `<button class="${M.body === k ? 'sel' : ''}" data-body="${k}">${b.ko}</button>`).join('')}</div>
        <h3>모양 <small>버스 — 만든 버스는 버스 차고 · 내 버스회사에서도 살 수 있어요</small></h3><div class="cc-row">${Object.entries(B).filter(([, b]) => b.bus).map(([k, b]) => `<button class="${M.body === k ? 'sel' : ''}" data-body="${k}">${b.ko}</button>`).join('')}</div>
        ${isBus ? '' : `<h3>크기</h3><div class="cc-row">${[[0, '작게'], [0.5, '보통'], [1, '크게']].map(([v, n]) => `<button class="${M.size === v ? 'sel' : ''}" data-size="${v}">${n}</button>`).join('')}</div>`}
        <h3>대표 색</h3><div class="cc-row">${PAINTS.map((c) => `<button class="cc-col ${M.color === c.hex ? 'sel' : ''}" data-pc="${c.hex}" style="background:${c.hex}" title="${c.name}"></button>`).join('')}</div>`,
      power: isBus ? `${grp('fuel', '연료', '전기 · 수소는 조용하고, 디젤 · CNG 는 엔진 소리가 달라요')}<h3>힘 <b id="cc-hpv">${M.hp}</b>마력 <small>(${hlo}~${hhi})</small></h3><input type="range" id="cc-hp" min="${hlo}" max="${hhi}" step="10" value="${M.hp}">` : `${grp('fuel', '연료')}${isE ? grp('motor', '모터') + (M.fuel === 'ev' ? grp('batt', '배터리', '클수록 멀리 가요') : '') : grp('eng', '엔진 구성') + grp('aspir', '과급', '힘이 세져요')}${grp('trans', '변속기')}${isE && M.motor === 'm2' || isE && M.motor === 'm3' || isE && M.motor === 'm4' ? '' : grp('drive', '구동 방식')}
        <h3>힘 <b id="cc-hpv">${M.hp}</b>마력 <small>(${hlo}~${hhi})</small></h3><input type="range" id="cc-hp" min="${hlo}" max="${hhi}" step="10" value="${M.hp}">${isE ? '' : grp('exhaust', '배기음', '엔진 구성 · 과급 · 배기음마다 소리가 달라요') + '<div class="cc-row" style="margin-top:8px"><button id="cc-snd" class="primary">🔊 엔진 소리 들어 보기</button></div>'}`,
      inside: isBus ? `${grp('seat', '좌석')}${grp('inner', '실내 색')}${grp('screen', '안내 화면')}` : `${grp('clu', '계기판', '고른 계기판이 실제 운전석에 나와요')}${grp('screen', '가운데 화면')}${grp('seat', '시트')}${grp('inner', '실내 색')}`,
      ride: `${grp('wheel', '휠 크기')}${grp('tire', '타이어')}${grp('susp', '서스펜션')}${grp('brake', '브레이크')}`,
      safe: `${grp('airbag', '에어백')}${grp('adas', '주행 보조 · 자율주행')}`,
      opt: `<h3>옵션 <small>여러 개 고를 수 있어요 · ${M.opts.length}개 골랐어요</small></h3><div class="cc-row">${CC.opts.map((x) => `<button class="${M.opts.includes(x[0]) ? 'sel' : ''}" data-opt="${x[0]}">${x[1]}<small class="cc-pr">+${x[2]}만</small></button>`).join('')}</div>`,
      sell: `${grp('warranty', '보증 기간', '길수록 잘 팔려요')}<h3>값 <b id="cc-prv">${won(M.price)}</b></h3><input type="range" id="cc-price" min="${lo}" max="${hi}" step="100000" value="${clamp(M.price, lo, hi)}"><div class="cc-row" style="margin-top:6px"><button id="cc-pauto">알맞은 값으로</button></div>`,
    };
    el.innerHTML = `<div class="garage cc-design"><div class="cc-left"><div class="pv" id="cc-pv" style="height:300px"></div><div class="cc-stat" id="cc-stat"></div>
      <div class="cc-row cc-act"><button id="cc-ecancel">취소</button><button id="cc-launch" class="primary big">${M.isNew ? '🚀 출시하기' : '💾 고친 대로 저장'}</button></div></div><div class="cc-opts">
      <div class="cc-tabs">${TABS.map(([k, n]) => `<button class="${tab === k ? 'sel' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
      ${sec[tab]}
      <p class="muted" id="cc-phint"></p>
    </div></div>`;
    const stat = () => {
      const z = customCarSpec(M), r2 = carcoRate(M);
      const st = carcoStars(M);
      $('#cc-stat').innerHTML = `<span>${starStr(st)} <b>${st}</b></span><span>🏁 최고 <b>${z.vmax}</b>km/h</span><span>⏱ 0→100 <b>${z.acc}</b>초</span><span>💪 <b>${z.hp}</b>마력</span><span>⚖️ <b>${z.mass.toLocaleString()}</b>kg</span><span>📏 <b>${z.len}</b>m</span><span>${z.isE ? `🔋 한 번 충전 <b>${z.range}</b>km` : `⛽ 연비 <b>${z.eco}</b>km/L`}</span><span>⚙️ ${escH(z.engDesc)}</span><span>⭐ 인기 <b>×${z.appeal}</b></span>`;
      $('#cc-phint').innerHTML = `알맞은 값은 <b>${won(z.fair)}</b>쯤이에요. 지금 값이면 한 시간에 약 <b>${r2.toFixed(1)}</b>대 팔리고, 한 대에 <b>${won(carcoProfit(M))}</b> 남아요 (한 시간에 약 <b>${won(Math.round(r2 * carcoProfit(M) / 1e5) * 1e5)}</b>). <small>(싸면 많이 팔리고 별점이 올라요 · 비싸면 한 대당 많이 남아요 · 옵션 · 안전 · 보증이 좋으면 인기가 올라가요 · 새로 낸 차는 처음 몇 시간 동안 더 잘 팔려요)</small>`;
      if ($('#cc-prv')) $('#cc-prv').textContent = won(M.price);
    };
    stat();
    const pv = () => { try { if (!preview) preview = new Preview(); preview.mount($('#cc-pv')); preview.show(customSpecOf({ ...M, id: M.id || 'my_preview' }), { color: M.color }); } catch (e) { /* 미리보기 없이도 계속 */ } };
    pv();
    const re = () => { if (M.priceAuto) M.price = customCarSpec(M).fair; renderCarCo(); };
    if ($('#cc-mname')) $('#cc-mname').oninput = (e) => { M.name = e.target.value; };
    $$('#cc-body [data-tab]').forEach((b) => b.onclick = () => { M._tab = b.dataset.tab; renderCarCo(); });
    $$('#cc-body [data-body]').forEach((b) => b.onclick = () => { M.body = b.dataset.body; re(); });
    $$('#cc-body [data-size]').forEach((b) => b.onclick = () => { M.size = +b.dataset.size; re(); });
    $$('#cc-body [data-k]').forEach((b) => b.onclick = () => { M[b.dataset.k] = b.dataset.v; if (b.dataset.k === 'fuel' || b.dataset.k === 'eng' || b.dataset.k === 'aspir' || b.dataset.k === 'motor') { const [l2, h2] = ccHpRange(M); M.hp = Math.round(clamp(M.hp, l2, h2) / 10) * 10; } re(); });
    $$('#cc-body [data-opt]').forEach((b) => b.onclick = () => { const id = b.dataset.opt; M.opts = M.opts.includes(id) ? M.opts.filter((x) => x !== id) : [...M.opts, id]; re(); });
    $$('#cc-body [data-pc]').forEach((b) => b.onclick = () => { M.color = b.dataset.pc; renderCarCo(); });
    if ($('#cc-hp')) { $('#cc-hp').oninput = (e) => { M.hp = +e.target.value; $('#cc-hpv').textContent = M.hp; if (M.priceAuto) { M.price = customCarSpec(M).fair; } stat(); }; $('#cc-hp').onchange = () => renderCarCo(); }
    if ($('#cc-price')) $('#cc-price').oninput = (e) => { M.price = +e.target.value; M.priceAuto = false; stat(); };
    if ($('#cc-pauto')) $('#cc-pauto').onclick = () => { M.priceAuto = true; re(); };
    if ($('#cc-snd')) $('#cc-snd').onclick = () => { try { const ok = app.audio && app.audio.revDemo(customEngineProfile({ eng: M.eng, aspir: M.aspir, exhaust: M.exhaust, fuel: M.fuel })); if (!ok) app.toast && app.toast('🔇 소리가 꺼져 있거나 아직 준비 중이에요. 화면을 한 번 누르고 다시 해 보세요', 'warn', 2600); } catch (e) { /* 소리 없이도 계속 */ } };
  $('#cc-ecancel').onclick = () => { ccEdit = null; renderCarCo(); };
    $('#cc-launch').onclick = () => {
      const name = (M.name || '').trim() || `${co.name} ${co.seq || 1}호`;
      const rec = { id: M.id || `my_${Date.now().toString(36)}`, name, body: M.body, size: M.size, ev: !!M.ev, hp: M.hp, color: M.color, price: M.price, sold: M.sold || 0, opts: [...(M.opts || [])], t0: M.isNew ? Date.now() : Math.max(M.t0 || 0, Date.now() - 10 * 36e5), rv: M.rv || [], frac: M.frac || 0 }; /* 새 차는 신차 효과 처음부터, 고쳐서 다시 내면(부분변경) 조금 되살아나요 */ for (const k2 of CC_KEYS) if (M[k2]) rec[k2] = M[k2];
      const i = co.models.findIndex((x) => x.id === rec.id); if (i >= 0) co.models[i] = rec; else { co.models.push(rec); co.seq = (co.seq || 1) + 1; }
      carcoSync(); save(); const isNew = M.isNew; ccEdit = null; renderCarCo();
      if (isNew) app.toast && app.toast(`🚀 <b>${escH(name)}</b> 출시! 상점에도 나오고, 다음에 게임을 켜면 길에서도 볼 수 있어요`, 'good', 4200);
    };
    return;
  }
  // ③ 회사 화면
  const rows = co.models.map((m) => { const q = customCarSpec(m), own = S.owned.some((o) => o.id === m.id); return `<div class="cc-car"><i style="background:${m.color}"></i><div><b>${escH(m.name)}</b><small>${CUSTOM_BODIES[m.body] ? CUSTOM_BODIES[m.body].ko : ''} · ${escH(q.engDesc)} · ${q.hp}마력 · 최고 ${q.vmax}km/h · ${won(m.price)}</small><small>${starStr(carcoStars(m))} ${carcoStars(m)} · 지금까지 <b>${(m.sold || 0).toLocaleString()}</b>대 판매 · 한 시간에 약 <b>${carcoRate(m).toFixed(1)}</b>대${Date.now() - (m.t0 || 0) < 24 * 36e5 ? ' · 🆕 신차 효과' : ''}${carcoTrend()[0] === m.body ? ' · 🔥 요즘 인기 차급' : ''}</small>${(() => { const rv = (m.rv && m.rv[0]) || carcoReview(m); return `<small class="cc-rv">💬 ${escH(rv.who)}: "${escH(rv.text)}"</small>`; })()}</div>
    <span class="cc-btns"><button data-drive="${m.id}" class="primary">🚗 ${own ? '타기' : '타 보기'}</button><button data-edit="${m.id}">✏️</button><button data-del="${m.id}">🗑</button></span></div>`; }).join('');
  el.innerHTML = `<div class="cc-head">${ccEmblem(co, 72)}<div><h2>${escH(co.name)}</h2><small>지금까지 <b>${(co.sold || 0).toLocaleString()}</b>대 팔아서 <b>${won(co.income || 0)}</b> 벌었어요</small></div><button id="cc-rename">✏️ 이름 · 상징</button></div>
    <div class="cc-biz"><span>🏬 대리점 <b>${SHOP_N[co.shop || 0]}</b>곳 <small>(판매 ×${SHOPS[co.shop || 0][0]})</small></span>${SHOPS[(co.shop || 0) + 1] ? `<button id="cc-grow">＋ 대리점 늘리기 <small>${won(SHOPS[(co.shop || 0) + 1][1])} → ×${SHOPS[(co.shop || 0) + 1][0]}</small></button>` : '<small>전국에 가득!</small>'}
      <span>${co.ad && co.ad.until > Date.now() ? `📣 ${escH(co.ad.name || '광고')} 중 <b>×${co.ad.k}</b> <small>(${Math.max(1, Math.ceil((co.ad.until - Date.now()) / 6e4))}분 남음)</small>` : '📣 광고'}</span>${co.ad && co.ad.until > Date.now() ? '' : Object.entries(ADS).map(([k, a]) => `<button data-ad="${k}">${a.ko} <small>${won(a.cost)} · ${a.h}시간 ×${a.k}</small></button>`).join('')}
      <span>🔥 요즘 인기 차급: <b>${carcoTrend()[1]}</b> <small>(1.5배 · 사흘마다 바뀌어요)</small></span></div>
    <button id="cc-new" class="primary big">＋ 새 차 · 버스 만들기</button>
    <div class="cc-list">${rows || '<p class="muted" style="padding:14px">아직 만든 차가 없어요. <b>＋ 새 차 만들기</b>를 눌러 첫 차를 설계해 보세요!</p>'}</div>
    <p class="muted">만든 차는 <b>자동차 상점</b>에, 만든 버스는 <b>버스 차고 · 내 버스회사</b>에도 나와요. 게임을 하는 동안 계속 팔리고(꺼 둔 동안에도 조금씩), 1~2분마다 판매 소식과 손님 후기가 와요. 낮 · 주말에 더 잘 팔리고, 값이 알맞고 별점이 높을수록, 대리점이 많을수록 잘 팔려요.</p>`;
  if ($('#cc-grow')) $('#cc-grow').onclick = () => { const e = carcoGrow(); app.toast && app.toast(e ? `⚠️ ${e}` : `🏬 대리점이 <b>${SHOP_N[S.carco.shop]}</b>곳으로 늘었어요!`, e ? 'warn' : 'good', 2600); renderCarCo(); };
  $$('#cc-body [data-ad]').forEach((b) => b.onclick = () => { const e = carcoAd(b.dataset.ad); app.toast && app.toast(e ? `⚠️ ${e}` : `📣 <b>${ADS[b.dataset.ad].ko}</b> 시작! 차가 더 잘 팔려요`, e ? 'warn' : 'good', 2600); renderCarCo(); });
  $('#cc-rename').onclick = () => { ccFound = { name: co.name, letter: co.letter || '', color: co.color, shape: co.shape || 'circle' }; renderCarCo(); };
  $('#cc-new').onclick = () => { if (co.models.length >= 12) return modal('<p>차는 12종까지 만들 수 있어요. 안 쓰는 차를 🗑 단종하고 만들어 주세요.</p>'); ccEdit = { isNew: true, name: '', body: 'sedan', size: 0.5, ev: false, fuel: 'gas', ...CC_DEF, opts: [], hp: 200, color: co.color && PAINTS.some((c) => c.hex === co.color) ? co.color : '#b01d24', price: 0, priceAuto: true }; renderCarCo(); };
  $$('#cc-body [data-edit]').forEach((b) => b.onclick = () => { const m = co.models.find((x) => x.id === b.dataset.edit); if (m) { ccEdit = { ...m, isNew: false, priceAuto: false }; renderCarCo(); } });
  $$('#cc-body [data-del]').forEach((b) => b.onclick = async () => {
    const m = co.models.find((x) => x.id === b.dataset.del); if (!m) return;
    const ok = await modal(`<p><b>${escH(m.name)}</b>을(를) 단종할까요?<br><small>내 차고에 있는 이 차도 함께 사라져요.</small></p>`, [{ label: '취소' }, { label: '단종', primary: true }]);
    if (ok !== 1) return;
    co.models = co.models.filter((x) => x.id !== m.id); S.owned = S.owned.filter((o) => o.id !== m.id); if (!S.owned.find((o) => o.uid === S.current) && S.owned[0]) S.current = S.owned[0].uid;
    carcoSync(); save(); renderCarCo();
  });
  $$('#cc-body [data-drive]').forEach((b) => b.onclick = () => {
    const m = co.models.find((x) => x.id === b.dataset.drive); if (!m || !BY_ID[m.id]) return;
    let o = S.owned.find((x) => x.id === m.id);
    if (!o) { o = newOwned(m.id, { color: m.color, opts: ['hud', 'hda2'], gift: '내 회사 시승차' }); o.color = m.color; S.owned.push(o); }
    S.current = o.uid; if (BY_ID[m.id].type === 'bus') busPick.bus = o.uid; save(); app.onVehicleChanged?.(); // 내가 만든 버스: 다음 버스 운행에서 이 버스로
    app.toast && app.toast(BY_ID[m.id].type === 'bus' ? `🚌 <b>${escH(m.name)}</b>을(를) 내 버스로 골랐어요 — 🚌 버스 운행 화면의 <b>버스 고르기</b>에 나와요 (🚗 자유 운전도 돼요)` : `🚗 <b>${escH(m.name)}</b>을(를) 내 차로 골랐어요 — 🚗 자유 운전으로 달려 보세요`, 'good', 3600); show('title');
  });
}

// ===== 버튼 바인딩 =====
function bindGo(root = document) {
  $$('[data-go]', root).forEach((b) => b.onclick = () => {
    const to = b.dataset.go;
    if (to === 'back') return show(app.inGame() ? 'pause' : 'title');
    if (['map', 'admin', 'mp', 'nav', 'career'].includes(to) && app.ready === false) return app.whenReady(() => show(to));
    show(to);
  });
}
export function registerScreen(id, fn) { RENDER[id] = fn; }
export function initUI(a) {
  app = a;
  bindGo();
  $('#p-resume').onclick = () => app.resume();
  $('#p-menu').onclick = () => app.toMenu();
  $('#exit-restart').onclick = () => show('title');
  window.addEventListener('resize', () => preview?.resize());
}
export function summaryModal(d) {
  return modal(`<div class="summary"><h3>${d.title}</h3>${d.grade ? `<div class="grade g-${d.grade}">${d.grade}</div>` : ''}<table>${d.rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>${d.bill ? `<div class="bill"><h4>🧾 과태료 고지서</h4><table>${d.bill.rows.map((r) => `<tr><th>${r.k}${r.c > 1 ? ` × ${r.c}` : ''}</th><td>${won(r.n)}</td></tr>`).join('')}<tr class="sum"><th>${d.bill.free ? d.bill.why : '낸 돈'}</th><td>${d.bill.free ? won(0) : '-' + won(d.bill.sum)}</td></tr></table></div>` : ''}</div>`, [{ label: '메인 메뉴' }, { label: '계속 주행', primary: true }, ...(d.depot ? [{ label: '🧽 차고지 정비하기' }] : [])]);
}
