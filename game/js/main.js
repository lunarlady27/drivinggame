import * as THREE from 'three';
import { streamCorridor, buildCorridorNear } from './corridor.js';
import { streamRegion, buildRegionNear, updateRegionSignals } from './region.js';
import { clearParked, clearAlong, trimBld, instLodTick, detailTick, terrainH, buildWorld, streamBuildings, pruneBuildings, buildBuildingsNear, W, roadInfoAt, zoneAt, onBump, groundY, stepY, levelAt, updateSignals, signalState, queryColliders, blocked, UG, obNearest, linkY, railDist, edgesNear, lanePos , updateLabels, linksFromPts, routeDir } from './world.js';
import { Train } from './train.js';
import { buildVehicle, buildPed, animPed, randomPlate, applyEnv, setEnvIntensity, MAT, buildAvatar, swapBusCluster, BUS_CLUSTERS, CL_OPTS, CLU_LAY, cluLay } from './models.js';
const MAT_CABIN = MAT.cabinLight;
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Showroom } from './showroom.js';
import { Multiplayer } from './mp.js';
import { Race } from './race.js';
import { FB, fbConfigured, fbInit, flushUp, setOnRemoteApplied, isAdmin } from './firebase.js';
import { ensureQuests, questAdd } from './quests.js';
import { VehicleSim } from './physics.js';
import { Traffic, jamOf, setBaseJam } from './traffic.js';
import { Env } from './env.js';
import { GameAudio } from './audio.js';
import { HUBS, hubNear, tripsFrom, playTrip, decorateAirport, hubSign } from './travel.js';
import { hsrLines } from './railnet.js';
import { S, load, save, ownedBy, hasOpt, initCloud, flushCloud } from './state.js';
import { BY_ID, ROUTES, ROUTE_COLORS, DISTRICTS, BUS_TYPES, trimKind, dongAt, designSpec } from './data.js';
import { shopInfo, buildShopRoom, buildHomeRoom, roomMove, KIMBAP } from './shopint.js';
import { Nav, arrowSVG, fmtDist, TURN_WORD } from './nav.js';
import { initCareer, careerTick, careerDriveFare, careerBusFor, careerAddBuilt } from './career.js';
import { initMapEdit, myMapToPlay, playMyMap } from './mapedit.js';
import { initStory, storyOn, storyGate, renderCard as storyCard } from './story.js';
import { initGod, openGod } from './godmode.js';
import { initDaily } from './daily.js';
import { initRealSigns, updateRealSigns } from './realsigns.js';
import { Broadcast } from './broadcast.js';
import { MusicPlayer, SONGS } from './musicplayer.js';
import { initNavUI } from './navui.js';
import { openAdmin, evOn, evList, ADMIN_EVENTS } from './admin.js';
import { carcoSync, carcoTick } from './carco.js';
import { DuoMission } from './duo.js';
import { stampTick, renderStampBook, stampCount, STAMPS } from './stamps.js';
import { openDepot } from './depot.js';
import { initAdmin, ensureAdmin, syncAdminWithWorld, adminTick, customRoutesForWorld, customRoutesForRegion, routeWeightOf, companyNameOf, routeModelOf, routeLiveryOf } from './admin.js';
import { MAP_TH, mapTh, rCol, rCase, drawBlds, landOf, drawWater, drawRoute, drawNames } from './maplook.js';
import { setMapTheme, drawCityMap, mapView, cityAt, cityBox } from './mapdraw.js';
import { SUBWAY } from './subway.js';
import { Transit } from './transit.js';
import { Metro3D } from './metro3d.js';
import { Hazards } from './hazards.js';
import { PadInput } from './gamepad.js';
import { busTurns, hairpins, AutoDrive, manualPath, planPath } from './autodrive.js';
import { layOf, isCam, setSkin, theme as tabTheme, mascot as tabMascot } from './tabviews.js';
import { openPick, closePick, pickOpen, styleName } from './picker.js';
import { initUI, show, hideAll, currentScreen, summaryModal, drawWorldMap, modal , openBusSetup, renderConfig } from './ui.js';
import { BusRouteMission, CheckpointMission, ParkingMission, FreeMission, MODES } from './missions.js';
import { TaxiMission, DeliveryMission, LicenseMission, CharterMission, ExpressMission, TreasureMission, HighwayBusMission } from './jobs.js';
import { EmergencyMission } from './emergency.js';
import { makeHeadUnit, huTheme } from './headunit.js';
import { Stage } from './stage.js';
import { BisPanel } from './bis.js';
import { StopBis } from './stopbis.js';
import { PostFX } from './postfx.js';
import { SharpView } from './sharp.js';
import { WARP, installWarp, warpGrad, altitudeAt } from './warp.js';
import { Skyline } from './skyline.js';
import { arcPath, needDecel, manualThreat, evadePlan, evadeSteer, staticHit } from './guard.js';
import { Achievements } from './achieve.js';
import { SideCam, watchSide } from './sidecam.js';
import { Police } from './police.js';
import { setupWear, applyWear, addDamage, addDirt, powerMul, Smoke, serviceMenu, PhotoMode } from './extras.js';
import { clamp, lerp, won, isTouch, angDiff, CLK, clockH } from './util.js';

// 오래된 사파리(아이패드)에서 .at()이 없어 멈추지 않게
for (const C of [Array, String]) if (!C.prototype.at) Object.defineProperty(C.prototype, 'at', { configurable: true, writable: true, value: function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; } });
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
load();
S.settings.realTime = true; // 🕐 켤 때마다 하늘도 지금 실제 시각부터 (놀다가 날씨 판에서 바꾸면 그때만 바뀜)
// 처음 실행(또는 이 버전 처음): 기기에 맞게 그래픽 품질 자동 선택 — 휴대폰·태블릿은 '낮음'
if (S.settings.qv !== 3) {
  S.settings.qv = 3;
  const mobile = isTouch || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  S.settings.quality = mobile || (navigator.hardwareConcurrency || 8) <= 4 ? 'low' : 'medium';
  if (mobile) { S.settings.traffic = 'low'; S.settings.fx = false; S.settings.sharp = false; } // 태블릿: 가볍게 시작
  try { save(); } catch (e) { /* 저장 실패해도 계속 */ }
}
// 지난번에 시작하다가 튕겼으면(태블릿 메모리 부족 등) 이번엔 가볍게: 그래픽 '낮음' · 거울 · 효과 끔 · 차 적게
let SAFE_NOTE = '';
try {
  const b = JSON.parse(localStorage.getItem('rk_boot') || 'null');
  if (b && b.n >= 1 && Date.now() - b.t < 30 * 60 * 1000) {
    const before = S.settings.quality;
    S.settings.quality = 'low'; S.settings.fx = false; S.settings.mirrors = false;
    if (b.n >= 2) { S.settings.traffic = 'low'; S.settings.peds = false; localStorage.setItem('rk_ultra', JSON.stringify({ t: Date.now() })); }
    SAFE_NOTE = before !== 'low' || b.n >= 2 ? '⚠️ 지난번에 시작하다가 꺼져서 그래픽을 가볍게 바꿨어요 (설정에서 다시 바꿀 수 있어요)' : '';
    try { save(); } catch (e) { /* 무시 */ }
  }
  localStorage.setItem('rk_boot', JSON.stringify({ n: b && Date.now() - b.t < 30 * 60 * 1000 ? b.n + 1 : 1, t: Date.now() }));
} catch (e) { /* 저장소를 못 쓰면 그냥 진행 */ }
const bootOk = () => { try { localStorage.removeItem('rk_boot'); } catch (e) { /* 무시 */ } };
addEventListener('pagehide', bootOk);
const Q = S.settings.quality;
// 태블릿 · 폰 + 낮음: 더 가볍게 (화면 해상도 1배 · 보이는 거리 짧게 · 거울 · 카메라 덜 자주)
const LITE = Q === 'low' && (isTouch || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
globalThis.__rkLite = LITE; // 태블릿: 계기판 그림을 작게 (자주 다시 그려도 가볍게)
let ULTRA = false; try { const u = JSON.parse(localStorage.getItem('rk_ultra') || 'null'); ULTRA = LITE && !!u && Date.now() - u.t < 3 * 24 * 3600e3; } catch (e) { /* 무시 */ } // 화면이 한 번 사라졌으면 더 가볍게
const QF = Q === 'high' ? 1 : Q === 'medium' ? 0.8 : ULTRA ? 0.32 : LITE ? 0.42 : 0.55; // 보이는 거리 비율

// ===================== 렌더러 =====================
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: true }); // 테두리 부드럽게는 sharp.js 의 풍경 그림판에서 해요
const worldPR = () => Math.min(devicePixelRatio, S.settings.sharp ? 2 : Q === 'high' ? 1.6 : Q === 'medium' ? 1.35 : ULTRA ? 0.9 : LITE ? 1 : 1.15); // 풍경 해상도
const NPR = Math.min(devicePixelRatio || 1, ULTRA ? 1.25 : 2); // 화면은 늘 기기의 진짜 화소로 (계기판 · 태블릿이 또렷하게)
renderer.setPixelRatio(NPR);
const view = new SharpView(renderer, { npr: NPR, samples: Q !== 'low' || (LITE && !ULTRA) ? 4 : 0, crisp: !ULTRA });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = Q !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
$('#game').appendChild(renderer.domElement);
// 그래픽 메모리가 모자라 화면이 하얗게 사라지면(태블릿): 먼저 저절로 돌아오길 4초 기다리고,
// 안 돌아오면 '초경량'으로 바꿔 새로고침 — 같은 일이 반복되면 무한 새로고침 대신 안내만
let glLostT = 0;
const glNote = document.createElement('div');
glNote.style.cssText = 'position:fixed;inset:0;z-index:9999;display:none;place-items:center;background:rgba(11,15,20,.92);color:#fff;font:700 19px sans-serif;text-align:center;line-height:1.6';
document.body.appendChild(glNote);
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  glNote.innerHTML = '🔧 화면을 다시 준비하는 중이에요… 잠시만요';
  glNote.style.display = 'grid';
  clearTimeout(glLostT);
  glLostT = setTimeout(() => {
    // 브라우저가 탭을 새로 열어도(삼성 인터넷 메모리 부족) 기억하도록 localStorage에 — 10분 안에 또 그러면 다시 시작하지 않고 안내만
    let n = 0; try { const g = JSON.parse(localStorage.getItem('rk_gl') || 'null'); n = (g && Date.now() - g.t < 10 * 60e3 ? g.n : 0) + 1; localStorage.setItem('rk_gl', JSON.stringify({ n, t: Date.now() })); localStorage.setItem('rk_ultra', JSON.stringify({ t: Date.now() })); } catch (er) { /* 무시 */ }
    try { S.settings.quality = 'low'; S.settings.traffic = 'low'; S.settings.peds = false; S.settings.mirrors = false; S.settings.fx = false; save(); } catch (er) { /* 무시 */ }
    if (n <= 1) { glNote.innerHTML = '🔧 그래픽 메모리가 부족해서<br>더 가볍게 바꿔 다시 시작해요…'; setTimeout(() => location.reload(), 1200); }
    else glNote.innerHTML = '😥 이 기기의 그래픽 메모리가 부족해요<br><small>다른 앱과 브라우저 탭을 모두 닫은 뒤</small><br><button onclick="location.reload()" style="margin-top:14px;padding:12px 26px;border-radius:12px;border:0;background:#2fb8ff;color:#fff;font:800 18px sans-serif">다시 시작</button>';
  }, 4000);
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => { clearTimeout(glLostT); glNote.style.display = 'none'; renderer.shadowMap.needsUpdate = true; }, false);
// 차량 반사용 환경맵
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  applyEnv(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3600);
installWarp(renderer); WARP.mainCam = camera; // ⛰️ 땅 높낮이: 그릴 때 실제 높이만큼 올려 그려요
camera.position.set(0, 30, -60);

// 사이드미러 (렌더 타깃 → 화면 위 오버레이)
const MRW = LITE ? 200 : Q === 'low' ? 240 : 360, MRH = LITE ? 122 : Q === 'low' ? 146 : 220;
const mirrorRT = [new THREE.WebGLRenderTarget(MRW, MRH), new THREE.WebGLRenderTarget(MRW, MRH)];
mirrorRT.forEach((r) => (r.texture.colorSpace = THREE.SRGBColorSpace));
const mirCC = new THREE.Color(), mirrorCam = [new THREE.PerspectiveCamera(34, 360 / 220, 0.5, Q === 'low' ? 160 : 400), new THREE.PerspectiveCamera(34, 360 / 220, 0.5, Q === 'low' ? 160 : 400)];
const overlay = new THREE.Scene(); overlay.userData.noWarp = true; // 땅 높낮이는 운전하는 세상에만
const overlayCam = new THREE.OrthographicCamera(0, innerWidth, innerHeight, 0, -1, 1);
const mirrorQuads = mirrorRT.map((rt) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }));
  overlay.add(m); return m;
});
const mirrorFrames = [0, 1].map(() => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  m.position.z = -0.5; overlay.add(m); return m;
});
// 🔲 작은 어라운드뷰(항상) · 🚪 문 카메라(버스 문이 열리면 승하차 모습) — 작은 텍스처에 가끔 그려서 가볍게
const PANE_RT = { around: new THREE.WebGLRenderTarget(LITE ? 160 : 220, LITE ? 160 : 220), door: new THREE.WebGLRenderTarget(LITE ? 220 : 320, LITE ? 150 : 210) };
Object.values(PANE_RT).forEach((r) => (r.texture.colorSpace = THREE.SRGBColorSpace));
const aroundCam = new THREE.PerspectiveCamera(60, 1, 0.5, 120), doorCam = new THREE.PerspectiveCamera(70, 320 / 210, 0.2, 80);
const paneQuads = {}, paneFrames = {};
for (const k of ['around', 'door']) {
  paneQuads[k] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: PANE_RT[k].texture, toneMapped: false })); paneQuads[k].visible = false; overlay.add(paneQuads[k]);
  paneFrames[k] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0b0e12 })); paneFrames[k].position.z = -0.5; paneFrames[k].visible = false; overlay.add(paneFrames[k]);
}
// 어라운드뷰 가운데 내 차 표시
const aroundMe = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.0, toneMapped: false })); aroundMe.visible = false; overlay.add(aroundMe);
// 후측방 충돌 경고(BCA): 사이드미러 바깥 위쪽 모서리의 주황 경고등 (사각지대에 차가 있으면 켜짐, 그쪽 깜빡이 켜면 깜빡)
const bcaTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.strokeStyle = '#ffb02e'; x.lineWidth = 5; x.lineJoin = 'round'; x.beginPath(); x.moveTo(32, 6); x.lineTo(60, 56); x.lineTo(4, 56); x.closePath(); x.stroke();
  x.fillStyle = '#ffb02e'; x.fillRect(22, 34, 20, 12); x.fillRect(26, 28, 12, 8); x.fillStyle = '#222'; x.fillRect(24, 46, 5, 4); x.fillRect(35, 46, 5, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const bcaIcons = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bcaTex, transparent: true, toneMapped: false, depthTest: false })); m.position.z = 0.2; m.visible = false; overlay.add(m); return m; });
// 🔴 브레이크등 빛: 꼬리등 자리에 빨간 빛 판을 붙여, 밟으면 또렷하게 빨갛게 (낮에도 잘 보이게)
let GLOW_TEX = null;
function glowTex() {
  if (GLOW_TEX) return GLOW_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,240,235,1)'); gr.addColorStop(0.22, 'rgba(255,40,30,0.95)'); gr.addColorStop(0.55, 'rgba(255,0,0,0.35)'); gr.addColorStop(1, 'rgba(255,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  GLOW_TEX = new THREE.CanvasTexture(c); return GLOW_TEX;
}
function addBrakeGlow(obj, spec) {
  const L = obj.lights, body = obj.body || obj.group; if (!L || !L.tail || !body) return;
  body.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3(), pts = [];
  obj.group.traverse((o) => {
    if (!o.isMesh || o.material !== L.tail || !o.geometry.attributes.position) return;
    m.multiplyMatrices(inv, o.matrixWorld); const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pts.push(v.x, v.y, v.z); }
  });
  if (pts.length < 9) return;
  let zMin = 1e9, yMin = 1e9; for (let i = 0; i < pts.length; i += 3) { zMin = Math.min(zMin, pts[i + 2]); yMin = Math.min(yMin, pts[i + 1]); }
  const sides = { 1: [0, 0, 0, 0, -1e9], '-1': [0, 0, 0, 0, -1e9] };
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], z = pts[i + 2]; if (z > zMin + 0.6 || y > yMin + 0.75 || Math.abs(x) < 0.25) continue; // 아래쪽 뒤 램프만 (버스 윗 램프 · 가운데 바 빼고)
    const S = sides[x > 0 ? 1 : '-1']; S[0] += x; S[1] += y; S[2] += z; S[3]++; S[4] = Math.max(S[4], Math.abs(x));
  }
  const mat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false });
  const bus = !!spec && spec.type === 'bus', sz = bus ? 0.95 : 0.62, geo = new THREE.PlaneGeometry(sz, sz);
  const glows = [];
  for (const k of [1, '-1']) {
    const S = sides[k]; if (!S[3]) continue;
    const q = new THREE.Mesh(geo, mat); q.rotation.y = Math.PI; q.position.set(S[0] / S[3], S[1] / S[3], zMin - 0.04); q.renderOrder = 5; q.frustumCulled = false; body.add(q); glows.push(q);
  }
  // 가운데 높은 브레이크등 (보조 제동등)
  const hi = new THREE.Mesh(new THREE.PlaneGeometry(bus ? 0.9 : 0.5, bus ? 0.22 : 0.14), new THREE.MeshBasicMaterial({ color: 0x3a0606 }));
  const bb = new THREE.Box3().setFromObject(body).applyMatrix4(inv), yTop = bb.max.y;
  hi.rotation.y = Math.PI; hi.position.set(0, yTop - (bus ? 0.35 : 0.12), zMin - 0.01); hi.renderOrder = 4; body.add(hi);
  obj.brakeGlow = { mat, hi: hi.material, glows };
}

function updateBCA(P, blinkOn) {
  const sim = P.sim, s = Math.sin(sim.heading), c = Math.cos(sim.heading), on = [false, false];
  if ((sim.kmh > 8 || G.bcaDemo) && !P.onFoot) for (const a of traffic.cars) {
    if (!a.active) continue;
    const dx = a.x - sim.x, dz = a.z - sim.z, lon = dx * s + dz * c, lat = dx * c - dz * s;
    if (lon < -15 || lon > 1 || Math.abs(lat) < 1.6 || Math.abs(lat) > 5.5) continue;
    on[lat > 0 ? 0 : 1] = true;
  }
  const t = performance.now();
  bcaIcons.forEach((m, i) => {
    const blinkHere = i === 0 ? blinkOn.l : blinkOn.r;
    m.visible = on[i] && (!blinkHere || (t % 500) < 300);
  });
  G.bca = on;
}
// 📹 깜빡이를 켜면: 그쪽 뒤에서 차가 오는지 살피고 '삐삐' 경고 (카메라 화면 테두리도 빨갛게)
function sideWatch(dt, P) {
  const sd = P.onFoot || P.hazard ? 0 : P.blink, sim = P.sim; // -1 왼쪽 · 1 오른쪽
  if (G.frame % 5 === 0) {
    const list = mp.active ? traffic.cars.concat(mp.agents()) : traffic.cars;
    sidec.watch.l = sd === -1 ? watchSide(sim, P, list, 1) : null; sidec.watch.r = sd === 1 ? watchSide(sim, P, list, -1) : null;
  }
  const w = sd === -1 ? sidec.watch.l : sd === 1 ? sidec.watch.r : null;
  if (!w || S.settings.blinkBeep === false || (stage && stage.on)) { G.sideT = 0; return; }
  G.sideT = (G.sideT || 0) - dt;
  if (G.sideT <= 0) { // 삐삐 — 옆에 붙었으면 빠르게, 다가오는 중이면 조금 느리게, 서 있을 땐 가끔
    G.sideT = sim.kmh < 3 ? 2.6 : w.d < 2 ? 0.52 : 0.85;
    try { audio.tone(1760, 0.075, 'square', 0.055); audio.tone(1760, 0.075, 'square', 0.055, 0.13); } catch (e) { /* 무시 */ }
  }
}
// 카메라 화면을 어디에 띄울지: 디지털 계기판 → 버스 태블릿 → (바늘 계기판 승용차) 가운데 내비 화면 → 바깥 시점이면 화면 위 작은 창
function sideCamFrame(dt) {
  const P = G.P, inV = G.state === 'play' && P && !P.onFoot && !G.photo && !G.demo && !(transit && transit.riding) && !(G.mission instanceof DuoMission);
  const cam = CAMS[G.camMode][0], hb = document.body.classList;
  if (!inV || cam === 'free') { sidec.hideAll(); G.dashCam = null; hb.remove('revcam', 'camfb'); if (huHi.firstChild && huHi.firstChild.style) huHi.firstChild.style.clipPath = ''; return; }
  const o = P.obj, rev = camv.on, side = !rev && !P.hazard && S.settings.blinkCam !== false && cam !== 'svm' ? P.blink : 0, drv = cam === 'driver', bus = P.spec.type === 'bus';
  const hosts = {};
  if (drv && o.dashMesh && o.dash && o.dash.cam) hosts.cluster = { mesh: o.dashMesh, cam: o.dash.cam, col: o.dash.camCol };
  if (drv && !bus && o.huMesh) hosts.hu = o.huMesh;
  if ((drv || cam === 'interior') && o.tablet) hosts.tablet = o.tablet.mesh;
  if (side || rev) { if (G.frame % 12 === 0 || !G.scRect || G.scW !== innerWidth + innerHeight * 7) { G.scRect = popRects(); G.scW = innerWidth + innerHeight * 7; } } else G.scRect = null;
  const tl = hosts.tablet && o.tablet.lay, tabCam = !tl ? null : tl.full ? (isCam(tl.full) ? [{ kind: tl.full, side: 'f', rect: [0.006, 0.012, 0.994, 0.988] }] : null) : [isCam(tl.l) && { kind: tl.l, side: 'l', rect: [0.006, 0.012, 0.577, 0.988] }, isCam(tl.r) && { kind: tl.r, side: 'r', rect: [0.59, 0.012, 0.994, 0.988] }].filter(Boolean);
  sidec.update(dt, { P, scene, side, rev, hosts, tabCam: tabCam && tabCam.length ? tabCam : null, tabMap: o.tablet && o.tablet.mapRect, steer: G.steerIn, dist: camv.dist, popup: G.scRect && G.scRect.side, revPopup: G.scRect && G.scRect.rev, nightF: env.nightF });
  { const hu = sidec.where.includes('hu'), c = huHi.firstChild, cp = hu && !rev ? (side < 0 ? 'inset(0 0 0 50%)' : 'inset(0 50% 0 0)') : ''; if (c && c.style && c.style.clipPath !== cp) c.style.clipPath = cp; hb.toggle('revcam', hu && rev); } hb.toggle('camfb', rev && sidec.where === 'popup');
  G.dashCam = sidec.where.includes('cluster') ? (rev ? 'rev' : side < 0 ? 'L' : 'R') : null;
}
// 화면 위 창 자리 (다른 표시와 안 겹치게 재서 정함)
function popRects() {
  const W0 = innerWidth, H0 = innerHeight, R = (id) => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden') || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return r.width ? r : null; };
  const mm = R('minimap'), top = mm && mm.top < H0 * 0.4 ? mm.bottom + 12 : 96, nv = document.body.classList.contains('navside') ? R('navui') : null;
  const y0 = nv && nv.right > W0 * 0.7 ? Math.max(top, nv.bottom + 10) : top; let bot = H0 - 16; for (const id of ['gearsel', 'pedals', 'mshift']) { const r = R(id); if (r) bot = Math.min(bot, r.top - 10); }
  let w = clamp(W0 * 0.2, 180, 340), h = w * 0.74; if (y0 + h > bot) { h = Math.max(104, bot - y0); w = Math.min(w, h * 1.5); }
  const x1 = W0 - 14, hh = clamp(H0 * 0.32, 130, 280), wt = hh * 0.66, wr = hh * 1.5, x = (W0 - wt - wr - 8) / 2, y = clamp(H0 * 0.14, 62, 120);
  return { side: [x1 - w, y0, x1, y0 + h], rev: [[x, y, x + wt, y + hh], [x + wt + 8, y, x + wt + 8 + wr, y + hh]] };
}
// 🚌 자율주행 버스: 정류장에서 오른쪽 차로로 붙어 서고 → 문 열고 승객 태우고 내리고 → 문 닫고 출발
function busAutoStop(ad, P, sim) {
  const m = G.mission, A = m && m.ai;
  autod.stopAt = m && m.state === 'drive' && m.stop && m.stop.link ? { L: m.stop.link, s: m.stop.s } : null;
  autod.keepRight = false; autod.stopDist = undefined; autod.keep2 = !!(m && m.parked && (m.parked.idx === m.idx || Math.hypot(m.parked.x - G.P.sim.x, m.parked.z - G.P.sim.z) < 45)); // 정류장을 떠난 뒤에도 그 차를 다 지나칠 때까지는 옆 차로로
  autod.busRoute = m && !m.home && m.route && m.route.links && P.spec.type === 'bus' ? m.route : null; // 회송 중에는 노선이 아니라 차고지 가는 길로
  if (!A || P.spec.type !== 'bus' || !P.obj.doors.length) return;
  if (S.settings.ad && S.settings.ad.stop === false && m.state === 'drive') return; // 정류장은 내가 직접
  const doors = P.obj.doors, front = doors[0], rear = doors[1] || doors[0];
  const v = Math.max(0, sim.vl), BD = (sim.brakeDecel || 7) * (globalThis.__brakeMul || 1);
  // 긴 버스는 교차로에서 크게 돌아야 해서: 노선이 꺾이는 곳 앞에선 시속 15km 이하로
  const L = autod.link, R = m.route, k = L && R.links ? R.links.indexOf(L) : -1;
  if (k >= 0 && m.state === 'drive') {
    const nx = R.links[(k + 1) % R.links.length], turn = Math.abs(angDiff(L.heading, nx.heading));
    const toEnd = (L.s1 ?? L.len) - ((sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z);
    if (turn > 0.5 && toEnd < 110) { const vt = turn > 1.2 ? 3.8 : 5.2, d = Math.max(0.5, toEnd - 4), a = (v * v - vt * vt) / (2 * d); // 꺾이는 곳까지 남은 거리에 맞춰 살살
      if (v > vt && a > 0.75) { ad.throttle = 0; ad.brake = Math.max(ad.brake || 0, clamp((a - 0.6) / BD, 0.02, 0.6)); autod.why = '회전 앞 감속'; } else if (toEnd < 12) ad.throttle = Math.min(ad.throttle, 0.35); }
  }
  // 서 있을 때 브레이크를 계속 밟으면 자동 기어가 후진으로 바뀌어서 → 멈춘 뒤엔 주차 브레이크(hold)로 잡기
  const stopHard = () => { ad.throttle = 0; if (v < 0.4) { ad.brake = 0; ad.hold = true; } else ad.brake = 1; };
  if (sim.gear === 'R') sim.gear = 'D';
  if (m.state === 'drive') {
    // 정류장을 떠날 때 문이 열려 있으면 먼저 닫고 출발
    if ((front.target || rear.target) && v < 1) { if (front.target) audio.door(false); if (rear.target && rear !== front) audio.door(false, true); front.target = 0; rear.target = 0; }
    if (front.t > 0.05 || rear.t > 0.05) { stopHard(); return; }
    if (!A.need || A.along > 4 || (autod.yard && !autod.yard.loop)) return; // 차고지에서 나가는 중엔 담 너머 정류장을 보고 서지 않게
    if (G.busGiveUp === m.stop || (autod.yard && autod.yard.loop && Math.abs(A.lat) > 10)) return; // 크게 도는 길이 정류장에서 멀리(10m 넘게) 떨어져 지나갈 땐 그 자리에 서지 않아요 · 한 번 포기한 정류장 앞에서 다시 서지 않아요
    // 정류장 바로 앞(같은 길 · 15m 안)은 정확한 직선 거리, 그 전엔 노선 따라 남은 거리
    const near = -A.along < 15 && Math.abs(A.lat) < 6;
    // 노선을 벗어나 다른 길로 가는 중이면: 정류장과 같은 길(옆 거리 8m 안)로 다가갈 때만
    //  (노선 따라 남은 거리는 '지금 노선 길 위에 있을 때'만 믿어요: 차고지에서 나와 정류장 길과 나란한 옆 골목(60m 안)을 달릴 때
    //   노선 위 자리가 정류장 바로 옆으로 잡혀, 50m 떨어진 골목에서 '정류장에 다 왔다'며 서 버렸어요 — 93번 무등도요)
    const dist = near ? -A.along : k >= 0 && A.routeDist !== null && A.routeDist !== undefined ? A.routeDist : Math.abs(A.lat) < 8 ? -A.along : 999;
    if (dist < -2) return;
    if (dist < 220) { autod.keepRight = true; autod.stopDist = dist; }
    if (dist > 160) return;
    // 실제 버스처럼: 남은 거리에 딱 맞는 세기로 고르게 밟다가, 서기 직전엔 살짝 풀어서 덜컥하지 않게
    const a = (v * v) / (2 * Math.max(0.35, dist - 0.15));
    if (globalThis.__adDbg) autod.sd = +dist.toFixed(1);
    if (dist < 0.4 && v < 1.2) stopHard();
    else if (a > 0.85 || (G.stopBrk && a > 0.45)) { G.stopBrk = true; ad.throttle = 0; ad.brake = Math.max(ad.brake || 0, clamp(((v < 0.8 ? a * 0.8 : a) - 0.6) / BD, 0.02, 1)); autod.why = '정류장 정차'; }
    else { G.stopBrk = false; ad.throttle = Math.min(ad.throttle, dist < 25 ? 0.25 : ad.throttle); }
    if (dist < 60 && G.autoBusStop !== m.stop) { G.autoBusStop = m.stop; toast(`🤖🚏 ${m.stop.name} 정류장에 섭니다`, 'info', 1800); }
    // 차로가 안 맞아 정차 판정이 안 되면 4초 뒤 그냥 지나감 (멈춰 버리지 않게)
    if (dist < 1.5 && v < 0.3) { G.busHoldT = (G.busHoldT || 0) + 1 / 60; if (G.busHoldT > 4) { ad.brake = 0; ad.hold = false; ad.throttle = 0.3; G.busGiveUp = m.stop; } } else G.busHoldT = 0; /* (포기는 그 정류장 내내: 조금 움직였다고 다시 4초씩 서면 5초에 10cm씩 기어가요) */
  } else if (m.state === 'stopped') {
    autod.keepRight = true;
    stopHard();
    const pend = A.board + A.alight + (A.runner ? 1 : 0);
    if (m.stopT > 60 && m.serve) { front.target = 0; rear.target = 0; m.serve(false); return; } // 무슨 까닭이든 너무 오래 서 있으면 문 닫고 다음 정류장으로
    if (pend > 0) {
      if ((A.board > 0 || A.runner || (A.alight > 0 && rear === front)) && front.target === 0) { front.target = 1; audio.door(true); }
      if (A.alight > 0 && rear !== front && rear.target === 0) { rear.target = 1; audio.door(true, true); }
    } else if (m.stopT > 1.2 && (front.target || rear.target)) {
      // 다 타고 내리면 문 닫기 (닫히면 미션이 출발 처리)
      if (front.target) audio.door(false); if (rear.target && rear !== front) audio.door(false, true); front.target = 0; rear.target = 0;
    }
  }
}
// 🚸 어린이 통학버스 특별 보호: 경광등 켜고 서 있는 통학차량 옆을 빠르게 지나가면 경고 · 벌금
function schoolBusRule(P) {
  const sim = P.sim; if (P.onFoot || sim.kmh < 12) return;
  const t = performance.now(); if (t - (G.schoolT || 0) < 8000) return;
  const s = Math.sin(sim.heading), c = Math.cos(sim.heading);
  for (const a of traffic.cars) {
    if (!a.active || !a.obj.school || a.v > 0.6) continue;
    const dx = a.x - sim.x, dz = a.z - sim.z, lon = dx * s + dz * c, lat = dx * c - dz * s;
    if (lon > -2 && lon < 5 && Math.abs(lat) < 4.5) {
      G.schoolT = t;
      audio.tone && audio.tone(880, 0.15, 'square', 0.05);
      fine(70000, '🚸 서 있는 어린이 통학버스 옆은 일시정지 후 천천히 지나가야 해요');
      return;
    }
  }
}
// 시연용: 왼쪽 뒤 사각지대에 차 한 대를 따라오게 해서 경고등을 보여 줌
function forceBlindCar(P) {
  const sim = P.sim, a = G.bcaCar && G.bcaCar.active ? G.bcaCar : (G.bcaCar = traffic.cars.find((c) => c.active && !c.isBus));
  if (!a) return;
  const h = sim.heading, s = Math.sin(h), c = Math.cos(h);
  a.x = sim.x - s * 6.5 + c * 3.4; a.z = sim.z - c * 6.5 - s * 3.4;
  a.obj.group.position.set(a.x, P.y || 0, a.z); a.obj.group.rotation.y = h; a.obj.group.updateMatrixWorld(true);
}
function layoutMirrors() {
  overlayCam.right = innerWidth; overlayCam.top = innerHeight; overlayCam.updateProjectionMatrix();
  // 버스: 사진처럼 왼쪽에 두 거울을 나란히 (왼쪽 거울 · 오른쪽(문쪽) 거울) / 승용차: 양옆
  let bus = false; try { bus = !!(G.P && G.P.spec && G.P.spec.type === 'bus'); } catch (e) { /* 아직 준비 전 */ }
  const w = innerWidth * (bus ? 0.13 : 0.18), h = w * (bus ? 0.72 : 0.6);
  const spots = bus ? [[innerWidth * 0.06 + w / 2, innerHeight * 0.47, 0], [innerWidth * 0.06 + w * 1.5 + 6, innerHeight * 0.47, 1]] : [[innerWidth * 0.18, innerHeight * 0.44, 0], [innerWidth * 0.84, innerHeight * 0.56, 1]];
  if (bus) { const bp = document.getElementById('blinkpad'), r = bp && bp.offsetParent ? bp.getBoundingClientRect() : null; if (r && r.height) for (const q of spots) q[1] = Math.max(q[1], innerHeight - r.top + 12 + h / 2); }
  // 작은 어라운드뷰: 미니맵 오른쪽 · 문 카메라: 거울 옆
  const az = Math.min(170, innerHeight * 0.22), mm = document.getElementById('minimap'), mr = mm && document.body.classList.contains('tabnav') && document.body.classList.contains('pads') ? { left: innerWidth - 4, right: innerWidth - 4, top: 64, bottom: 64, width: 1 } : mm ? mm.getBoundingClientRect() : { right: 280, bottom: innerHeight - 20 };
  const mmTop = mr.width && mr.top < innerHeight * 0.4; // 패드: 미니맵이 위쪽 → 어라운드뷰는 미니맵 왼쪽, 같은 높이
  const ax = mmTop ? mr.left - 10 - az / 2 : Math.max(mr.right, 200) + 10 + az / 2, ay = mmTop ? innerHeight - mr.top - az / 2 : innerHeight - (mr.bottom || innerHeight - 20) + az / 2;
  paneQuads.around.scale.set(az, az, 1); paneQuads.around.position.set(ax, ay, 0); paneFrames.around.scale.set(az + 6, az + 6, 1); paneFrames.around.position.set(ax, ay, -0.5);
  aroundMe.scale.set(az * 0.08, az * 0.2, 1); aroundMe.position.set(ax, ay, 0.1);
  // 문 카메라: 오른쪽 BIS 단말기 아래 · 버스 운전석이면 태블릿을 가리지 않게 그 위쪽
  let bt = false; try { bt = busTab(); } catch (e) { /* 아직 준비 전 */ }
  const tn = document.body.classList.contains('tabnav');
  const dw = Math.min(innerWidth * 0.2, 270), dh = dw * 0.62, nvE = document.getElementById('navui'), nvR = nvE && nvE.offsetParent && !nvE.classList.contains('hidden') ? nvE.getBoundingClientRect() : null,
    dx = innerWidth - 12 - dw / 2 - (bt && !tn && mmTop ? innerWidth - mr.left + 2 : 0),
    dTop = bt && (tn || mmTop) ? (tn ? (autod.on ? 146 : 98) : 92) : Math.min(innerHeight - dh - 10, Math.max(360, nvR && nvR.height ? nvR.bottom + 26 : 0)), dy = innerHeight - dTop - dh / 2;
  for (const [id, t, x, y] of [['pl-door', '🚪 문 카메라 · 승하차', dx - dw / 2, dy + dh / 2], ['pl-around', '🔲 어라운드뷰', ax - az / 2, mmTop ? ay - az / 2 - 22 : ay + az / 2], ['pl-mir', bus ? '🪞 왼쪽 · 오른쪽(문쪽) 거울' : '', spots[0][0] - w / 2, spots[0][1] + h / 2]]) {
    let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; e.className = 'panelab hidden'; document.body.appendChild(e); }
    e.textContent = t; e.style.left = Math.round(x) + 'px'; e.style.top = Math.round(innerHeight - y - 18) + 'px';
  }
  paneQuads.door.scale.set(dw, dh, 1); paneQuads.door.position.set(dx, dy, 0); paneFrames.door.scale.set(dw + 6, dh + 6, 1); paneFrames.door.position.set(dx, dy, -0.5);
  spots.forEach(([x, y, i]) => {
    mirrorQuads[i].scale.set(-w, h, 1); mirrorQuads[i].position.set(x, y, 0);
    mirrorFrames[i].scale.set(w + 8, h + 8, 1); mirrorFrames[i].position.set(x, y, -0.5);
    const iz = Math.max(18, h * 0.2); bcaIcons[i].scale.set(iz, iz, 1);
    bcaIcons[i].position.set(x + (i === 0 ? -1 : 1) * (w / 2 - iz * 0.7), y + h / 2 - iz * 0.7, 0.2);
  });
}
layoutMirrors();

// ===================== 상태 =====================
// 화면 정리(2026-12): 거울 · 어라운드뷰는 기본으로 끄고 🪞 버튼으로 켜요 (예전 저장값도 한 번 꺼 줌)
if (!S.settings.uiClean1) { S.settings.uiClean1 = 1; S.settings.mirrors = false; }
const G = {
  state: 'loading', mission: null, P: null, camMode: 0, simT: 0, keys: {}, touch: {},
  steerIn: 0, thrIn: 0, brkIn: 0, lookYaw: 0, lookPitch: 0, zoom: 1, lastLook: 0, camHeading: 0,
  shake: 0, sigT: 0, roadT: 0, road: null, prevRoad: null, speedT: 0, speedWarn: -99, busLaneT: 0, frame: 0,
  free: { pos: new THREE.Vector3(), yaw: 0, pitch: -0.2 }, refuel: null, bigMap: false, missionHTML: '', hintT: 0, menuT: 0, impactCool: 0,
  dirtyVehicle: false, mirrorsOn: S.settings.mirrors, prevToll: null,
};
const CAMS = [['chase', '추적 카메라'], ['driver', '운전석 시점'], ['interior', '실내 시점'], ['orbit', '3인칭 외부 시점'], ['svm', '서라운드 뷰 (옵션)'], ['free', '자유 카메라']];
let env, traffic, train, showroom, mp, nav, transit, race;
const hazards = new Hazards();
const autod = new AutoDrive();
const audio = new GameAudio();
let bc = null; // 방송 (app 이 생긴 뒤 만들어요)
const BC = () => bc || (bc = new Broadcast(audio, { W }));
audio.setVolume(S.settings.volume); audio.voice = S.settings.voice;

// ===================== 로딩 =====================
async function boot() {
  const bar = $('#loadFill'), txt = $('#loadText');
  // 내 계정 저장(클라우드) 읽기 — 늦게 오면 그때 반영
  const onSaveLoaded = (local, msg) => {
    ensureAdmin();
    if (app.ready) syncAdminWithWorld();
    if (showroom) { showroom.setFeatured(ownedBy(S.current)); showroom.setAvatar(S.avatar); }
    if (app.ready && G.state === 'menu') { setPlayer(ownedBy(S.current)); }
    if (env) { env.hour = S.world.hour; env.setWeather(S.world.weather); }
    app.refreshMenu && app.refreshMenu();
    toast(msg || (local ? '💾 이 기기에 저장된 기록을 불러왔어요' : '☁️ 내 계정에 저장된 기록을 불러왔어요'), 'good', 2600);
  };
  app.onSaveLoaded = onSaveLoaded;
  // 다른 도시 지도를 받으면: 노선 · 회사 설정에 반영
  W.onRegion = (def, st) => {
    if (st !== 'loaded') return;
    try { syncAdminWithWorld(); } catch (e) { console.warn(e); }
    if (nav) nav._places = null;
    try { for (const h of HUBS) if (h.reg === def.id) { hubSign(scene, h); hubCurb(h); if (h.kind === 'air') decorateAirport(scene, h); } } catch (e) { console.warn('airport', e); }
    try { if (transit) transit.addLines(SUBWAY.lines.filter((L) => L.city === def.id)); } catch (e) { console.warn('metro', e); }
    if (app.refreshMenu) app.refreshMenu();
  };
  initCloud(onSaveLoaded);
  // Firebase 계정 (설정돼 있을 때만): 로그인돼 있으면 계정 저장을 불러옴
  setOnRemoteApplied(() => onSaveLoaded(false, '☁️ ' + (FB.nick || '내') + ' 계정의 기록을 불러왔어요'));
  if (fbConfigured()) fbInit();
  // 자동 저장: 15초마다 · 앱을 닫거나 다른 앱으로 갈 때
  setInterval(() => { if (G.state === 'play' || G.state === 'pause') save(); }, 15000);
  const saveNow = () => { save(); flushCloud(); flushUp(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  window.addEventListener('pagehide', saveNow);
  try {
    // 1) 타이틀부터 바로 띄움 (쇼룸은 지도와 따로 그려짐)
    ensureAdmin();
    showroom = new Showroom();
    showroom.setFeatured(ownedBy(S.current));
    showroom.setAvatar(S.avatar);
    ensureQuests(S);
    app.careerAdd = careerAddBuilt;
    initUI(app);
    initNavUI(app);
    initAdmin(app); initCareer(app); initMapEdit(app); initStory(app); initGod(app); initDaily(app);
    // 🚌 노선 기점으로 지도를 옮겨 다시 불러온 경우: 로딩 · '눌러 시작' · 첫 화면을 건너뛰고 바로 출발 준비 화면
    let AS0 = null; try { AS0 = JSON.parse(localStorage.getItem('rk_autostart') || 'null'); if (AS0 && Date.now() - AS0.t > 120000) AS0 = null; } catch (e) { AS0 = null; }
    // ▶ 바로 출발로 이어 달릴 노선(지난번 '실제 노선 운행' · 처음이면 28번): 태블릿은 지도를 처음부터 그 노선 기점 둘레 + 노선 띠로 불러와요
    //  (예전엔 동네 둘레만 불러와서, 앱을 다시 열고 ▶를 누르면 노선이 동네 안에서 잘려 몇 정류장만 달리고 끝났어요)
    let PRE0 = null; if (!AS0 && LITE) try { const v = JSON.parse(localStorage.getItem('rk_last') || 'null'); if (v && v.id === 'realbus' && v.o && v.o.route && !v.o.region) PRE0 = String(v.o.route); else if (!v && !(S.world && S.world.lastPos)) PRE0 = '28'; } catch (e) { PRE0 = null; }
    if (AS0) {
      $('#loading').classList.add('hidden');
      GL.title = AS0.route ? `${AS0.route}번 · ${AS0.from ? AS0.from + ' 기점으로' : '출발 준비'}` : `${AS0.title || '내 지도'} · 출발 준비`; GL.busy = true; GL.hold = true;
      goLoad(true, 0, AS0.title ? '내가 만든 지도를 세우는 중' : '노선 둘레 지도를 불러오는 중');
      const un = () => { removeEventListener('pointerdown', un); try { audio.unlock && audio.unlock(); } catch (e) { /* 무시 */ } };
      addEventListener('pointerdown', un);
    } else
    // 로딩 화면: 다 되면 '화면을 눌러 시작' → 누르면 타이틀로 (지도는 그동안 뒤에서 만들어요)
    {
      bar.style.width = '100%'; txt.textContent = '준비 완료!';
      const st = $('#ldStart'); const shownAt = performance.now();
      const go = () => {
        if (performance.now() - shownAt < 400) return;
        removeEventListener('pointerdown', go); removeEventListener('keydown', go);
        $('#loading').classList.add('hidden');
        try { audio.unlock && audio.unlock(); } catch (e) { /* 무시 */ }
      };
      if (globalThis.HP_STORE) {
        // 게임 사이트판: 누를 필요 없이 바로 타이틀로 (소리는 처음 누를 때 켜요)
        $('#loading').classList.add('hidden');
        const un = () => { removeEventListener('pointerdown', un); removeEventListener('keydown', un); try { audio.unlock && audio.unlock(); } catch (e) { /* 무시 */ } };
        addEventListener('pointerdown', un); addEventListener('keydown', un);
        try { globalThis.HP_PORTAL && HP_PORTAL.loadingStop(); } catch (e) { /* 무시 */ }
      } else setTimeout(() => { if (st) st.classList.remove('hidden'); addEventListener('pointerdown', go); addEventListener('keydown', go); }, 900);
    }
    G.state = 'menu';
    show('title');
    requestAnimationFrame(frame);
    // 2) 지도는 뒤에서 만들기 (메뉴를 보는 동안)
    const pill = $('#worldPill');
    const T0 = performance.now(); G.loadProf = [];
    const prog = (p, t) => {
      G.loadProf.push([Math.round(performance.now() - T0), t, performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0]); G.worldP = p;
      // 타이틀에서도 지도 준비 상황을 작게 보여 주고, 출발을 눌러 기다리는 중이면 큰 준비 화면에
      if (pill) { pill.classList.remove('hidden'); pill.querySelector('i').style.width = Math.round(p * 100) + '%'; pill.querySelector('span').textContent = '🗺️ 광주 지도 준비 중 ' + Math.round(p * 100) + '%'; }
      if (app.waiters.length || GL.hold) goLoad(true, p, t);
    };
    let MYMAP = null; try { MYMAP = myMapToPlay(); } catch (e) { console.warn('mymap', e); }
    G.myMap = MYMAP;
    if (MYMAP) { document.body.classList.add('mymap'); const b = $('#t-mymap'); if (b) { b.classList.remove('hidden'); b.querySelector('b').textContent = MYMAP.name; } }
    globalThis.__rkSeason = S.settings.season || 'summer'; // 따로 고르지 않았으면 잎이 푸른 여름 (겨울 앙상한 가지는 '오늘 계절'을 골랐을 때만)
    await buildWorld(scene, prog, { extraRoutes: MYMAP ? [] : customRoutesForWorld(), quality: Q, lite: LITE, terrain: S.settings.terrain !== false, liteCenter: S.world && S.world.lastPos, liteHome: S.world && S.world.cityPos, customMap: MYMAP, liteRoute: AS0 ? (AS0.route && !AS0.region && AS0.mode !== 'express' ? AS0.route : null) : (MYMAP ? null : PRE0), liteRouteHome: !AS0 && !!PRE0 && !MYMAP });
    initRealSigns(scene, LITE).then((n) => { if (n) console.log('real places', n); });
    W.customRegionRoutes = customRoutesForRegion;
    if (W.regionDefs) W.pendingRoutes = [...(W.pendingRoutes || []), ...W.regionDefs.filter((d) => !d.loaded).flatMap((d) => customRoutesForRegion(d.id).map((r) => ({ ...r, color: BUS_TYPES[r.type]?.color })))];
    prog(0.95, '차들을 도로에 놓는 중...');
    await new Promise((r) => setTimeout(r, 0));
    syncAdminWithWorld();
    env = new Env(scene, renderer, Q);
    env.hour = S.world.hour; env.setWeather(S.world.weather);
    env.onThunder = () => audio.thunder();
    traffic = new Traffic(scene);
    traffic.weightFn = routeWeightOf; traffic.companyFn = companyNameOf; traffic.modelFn = routeModelOf; traffic.liveryFn = routeLiveryOf;
    app.traffic = traffic;
    traffic.init(ULTRA ? 80 : LITE ? 120 : Q === 'low' ? 160 : 320, ULTRA ? 12 : LITE ? 18 : Q === 'low' ? 24 : 46); // 태블릿: 차 · 사람 미리 만들어 두는 수를 줄여 메모리 아끼기
    train = new Train(scene, audio);
    transit = new Transit({
      scene, camera, audio, toast, traffic, G, quest: (id, n) => quest(id, n), enterMetro: (L, i) => openMetro('walk', L, i),
      hidePerson: (b) => { if (G.P && G.P.person) G.P.person.visible = !b; },
      placeFoot: (x, z, h) => { const P = G.P; P.px = x; P.pz = z; P.ph = h; P.plevel = 'surface'; G.camHeading = h; G.lookYaw = 0; snapCamera(); },
    });
    transit.build(scene, S.admin && S.admin.metro && S.admin.metro.lines);
    hazards.build(scene);
    traffic.hazards = hazards;
    app.transit = transit;
    mp = new Multiplayer(scene);
    app.mp = mp;
    mp.onChat = (n, m) => chatLine(n, m);
    race = new Race({
      scene, mp, toast, nav: null, spec: () => G.P && G.P.spec, py: () => (G.P && G.P.y) || 0, own: () => G.P && G.P.own,
      sim: () => G.P.sim, link: () => G.road && G.road.link, name: () => S.mp.name || '드라이버',
      place: (x, z, h) => { placePlayer(x, z, h); },
      navTo: (d) => { if (nav) nav.start(d, app.playerPose(), 'fast'); },
      beep: (hi) => { try { audio.tone(hi ? 1320 : 880, hi ? 0.35 : 0.12, 'square', 0.07); } catch (e) { /* 무시 */ } },
      ask: (html, name, yes) => {
        const el = $('#raceask'); el.querySelector('span').innerHTML = html; el.querySelector('span b').textContent = name; el.classList.remove('hidden');
        el.querySelector('.ra-y').onclick = () => { el.classList.add('hidden'); if (G.state !== 'play') startMode('free', {}); setTimeout(yes, G.state === 'play' ? 0 : 400); };
        el.querySelector('.ra-n').onclick = () => el.classList.add('hidden');
        clearTimeout(el._t); el._t = setTimeout(() => el.classList.add('hidden'), 20000);
      },
    });
    mp.onRace = (n, rc) => race.offer(n, rc);
    setPlayer(ownedBy(S.current));
    placeAt(W.spawns[S.world.spawn] || W.spawns.city);
    traffic.initialPlace(G.P.sim.x, G.P.sim.z, desiredTraffic());
    nav = new Nav(scene, audio);
    nav.voice = S.settings.navVoice !== false; nav.show3D = S.settings.nav3D !== false;
    nav.toast = (m, k, ms) => toast(m, k, ms);
    nav.onCamera = (c, kmh) => onSpeedCamera(c, kmh);
    nav.onArrive = (d) => { if (!d.auto) { toast(`🏁 <b>${d.name}</b>에 도착했어요!`, 'good', 3000); audio.chime && audio.chime(); quest('nav', 1); } };
    nav.recent = (S.nav && S.nav.recent) || [];
    app.nav = nav;
    app.ready = true;
    try { for (const h of HUBS) if (!h.reg) { hubSign(scene, h); hubCurb(h); if (h.kind === 'air') decorateAirport(scene, h); } } catch (e) { console.warn('airport', e); }
    if (pill) pill.classList.add('hidden');
    for (const f of app.waiters.splice(0)) f();
    try {
      const as = JSON.parse(localStorage.getItem('rk_autostart') || 'null'); localStorage.removeItem('rk_autostart');
      if (as && Date.now() - as.t < 120000) { goLoad(true, 1, '출발!'); setTimeout(() => { hideAll(); startMode(as.mode, { route: as.route, bus: as.bus || 'company', dir: as.dir, region: as.region || null, cutOk: true }); GL.hold = false; GL.busy = false; setTimeout(() => goLoad(false), 300); }, 200); }
      else if (GL.hold) { GL.hold = false; GL.busy = false; goLoad(false); }
    } catch (e) { GL.hold = false; GL.busy = false; goLoad(false); }
    // 나머지 광주 노선: 쉬는 틈에 하나씩 길 잇기 (운전 중엔 천천히)
    { let n = 0, on = false; const bg = () => { if (!W.gjPending || !W.gjPending.length) { on = false; W.gjSave && W.gjSave(); return; } const playing = G.state === 'play'; W.gjRegister(W.gjPending[0].id); if (++n % 5 === 0) W.gjSave(); setTimeout(bg, playing ? 1500 : 120); }; W.gjKick = () => { if (!on) { on = true; setTimeout(bg, 800); } }; W.gjKick(); }
    setTimeout(() => { if (!GL.busy) goLoad(false); }, 200);
  } catch (e) {
    console.error(e);
    $('#loading').classList.remove('hidden');
    txt.textContent = '불러오기 중 오류가 났어요: ' + e.message;
    void bar;
  }
}
setTimeout(boot, 0);

// ===================== 플레이어 차량 =====================
function disposeObj(obj) {
  scene.remove(obj.group);
  obj.group.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position.count > 200) o.geometry.dispose(); });
}
function setPlayer(own) {
  let spec = own.busCfg && own.busCfg.body ? designSpec(BY_ID[own.id], own.busCfg.body) : BY_ID[own.id]; // 처음부터 설계한 버스
  // 버스 연료 고르기: 디젤 / CNG (전기버스는 그대로)
  if (spec && spec.type === 'bus' && !spec.ev && own.busFuel && own.busFuel !== 'auto') spec = { ...spec, cng: own.busFuel === 'cng', id: spec.id + '_' + own.busFuel };
  const old = G.P;
  if (old) { disposeObj(old.obj); if (old.person) scene.remove(old.person); }
  const route = G.routeForSign;
  const obj = buildVehicle(spec, {
    color: own.color, wheel: own.wheel, plate: own.plate, livery: own.livery, company: own.company, interior: own.interior, cluster: own.cluster, busCfg: S.settings.busCluster && !(own.busCfg && own.busCfg.cluster && own.busCfg.cluster.style) ? { ...(own.busCfg || {}), cluster: { ...S.settings.busCluster } } : own.busCfg,
    route: route ? (route.region && route.name ? route.name : route.id) : '회송', dest: route ? route.dest : '차고지', routeColor: route ? ROUTE_COLORS[route.type] : '#555',
  });
  scene.add(obj.group);
  // 가운데 내비 화면 (차종별 인포테인먼트) + 와이드 화면 · 앰비언트 옵션
  if (obj.huMesh) {
    const wide = hasOpt(own, 'wide');
    const hu = makeHeadUnit(huTheme(spec), wide, spec);
    obj.huMesh.material = hu.mat; obj.hu = hu;
    if (wide) {
      obj.huMesh.scale.set(0.44, 0.154, 1); obj.huMesh.position.x -= 0.09; obj.huMesh.position.y -= 0.01; // 계기판 집과 겹치지 않게 조수석 쪽으로
      // 넓은 화면에 맞는 받침판 (화면이 허공에 떠 보이지 않게)
      const bp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.5 }));
      bp.scale.set(0.47, 0.225, 0.024); bp.position.copy(obj.huMesh.position); bp.quaternion.copy(obj.huMesh.quaternion); bp.translateZ(-0.0135); obj.body.add(bp);
    }
    if (hasOpt(own, 'ambient') && obj.cockpit) {
      const k = obj.cockpit, am = new THREE.MeshBasicMaterial({ color: hu.accent });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(k.W * 0.8, 0.008, 0.008), am);
      strip.position.set(0, k.cY + 0.1, k.dashZ - 0.2); obj.body.add(strip);
      for (const sx of [1, -1]) { const ds = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.9), am); ds.position.set(sx * (k.W * 0.42), k.cY + 0.08, k.dashZ - 0.85); obj.body.add(ds); }
    }
  }
  addBrakeGlow(obj, spec);
  // 전조등
  const spots = [];
  for (const hp of obj.headPos) {
    const sp = new THREE.SpotLight(0xfff1d6, 0, 120, 0.42, 0.55, 1.5);
    sp.position.copy(hp);
    sp.target.position.set(hp.x * 1.3, 0, hp.z + 30);
    obj.body.add(sp); obj.body.add(sp.target);
    spots.push(sp);
  }
  // 버스 실물 미러에 미러 화면 표시
  if (obj.mirrorFaces) obj.mirrorFaces.forEach((f, i) => { f.material = new THREE.MeshBasicMaterial({ map: mirrorRT[i].texture, side: THREE.DoubleSide }); f.scale.x *= -1; }); // 양면: 어느 쪽에서 봐도 까만 판이 아니라 거울
  G.dashLift = 0;
  const sim = new VehicleSim(spec, cfgOwn(own, spec));
  sim.basePower = sim.power; if (isAdmin() && S.gm && S.gm.boost > 1) sim.power *= S.gm.boost; // 👑 힘 배수
  obj.flames = makeFlames(obj, spec);
  document.body.classList.toggle('nos', !!sim.cfg.nitro);
  { const nb = $('#pedal-nos b'); if (nb) nb.textContent = spec.thrust ? '🚀' : 'NOS'; }
  G.P = { own, spec, obj, sim, spots, lights: false, blink: 0, hazard: false, wiper: 0, wiperPh: 0, onFoot: false, engine: true, park: false, cabin: true, gearMode: 'auto', person: null, y: 0, blinkAcc: 0, bell: false, bumpT: 0, lastBlinkOn: false };
  G.P.len = spec.len; G.P.wid = spec.wid;
  setupWear(G.P);
  if (old) { sim.reset(old.sim.x, old.sim.z, old.sim.heading); }
  syncPlayerModel(0);
  mShiftUI(); retUI();
  if (sim.manual) setTimeout(() => toast('⚙️ 수동 ' + sim.manual + '단 버스예요! 클러치(왼쪽 페달 · 왼쪽 Shift)를 밟고 → 기어 1단 → 클러치를 천천히 떼면서 엑셀. 변속도 클러치를 밟고 (R 윗단 · F 아랫단 · 화면 기어판)', 'info', 6500), 1200);
}
// 출발 지점이 없으면 (태블릿 가벼운 지도에서 그 길이 빠진 경우 등) 다른 출발 지점 → 지금 자리
function placeAt(sp) {
  if (!sp || !isFinite(sp.x)) sp = Object.values(W.spawns || {}).find((q) => q && isFinite(q.x) && !q.lazy);
  if (!sp) { const s = G.P && G.P.sim; if (s) placePlayer(s.x, s.z, s.heading); return; }
  placePlayer(sp.x, sp.z, sp.heading, sp.level);
}
// 구성(튜닝) 설정: 내 차는 차마다, 회사 버스는 차종마다 저장
function cfgOwn(own, spec) {
  const base = String(spec.id).replace(/_(cng|diesel)$/, '');
  const c = S.cfgBy && S.cfgBy[base];
  let o = own;
  if (own.cfg) o = c && c.vmax && !own.cfg.vmax ? { ...own, cfg: { ...own.cfg, vmax: c.vmax } } : own;
  else if (c) o = { ...own, cfg: c };
  // 🚀 모든 차 최고속도 (설정): 차마다 정한 값보다 먼저
  const all = +(S.settings && S.settings.vmaxAll) || 0;
  if (all > 0) o = { ...o, cfg: { ...(o.cfg || {}), vmax: all } };
  return o;
}
// 🚀 모든 차 최고속도 바꾸기 → 지금 타는 차에 바로 적용
function setVmaxAll(v) {
  S.settings.vmaxAll = v > 0 ? Math.round(v) : 0; save();
  if (G.P && G.P.sim && !G.P.onFoot) { try { reloadSim(); } catch (e) { console.warn(e); } }
  toast(v > 0 ? `🚀 모든 차 최고속도 <b>${Math.round(v)}km/h</b> — 지금 차에 바로 적용했어요` : '🚀 모든 차 최고속도: 차마다 원래 속도로', 'info', 2200);
  refreshVmaxUI();
}
function refreshVmaxUI() { for (const el of document.querySelectorAll('[data-vmall-v]')) el.textContent = S.settings.vmaxAll ? S.settings.vmaxAll + 'km/h' : '차마다 기본'; }
// 배기구 불꽃 (니트로 · 팝콘배기)
function makeFlames(obj, spec) {
  const out = [];
  // 전기차는 불꽃 대신 하얀 압축공기 분사 (스카이로드 추진기)
  const mat = new THREE.MeshBasicMaterial({ color: spec.ev ? 0xa8d8ff : 0xff8a2a, transparent: true, opacity: spec.ev ? 0.55 : 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: spec.ev ? 0xffffff : 0x7fc8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const xs = spec.type === 'bus' ? [-spec.wid * 0.38] : spec.hp > 300 ? [-spec.wid * 0.3, spec.wid * 0.3] : [-spec.wid * 0.3];
  for (const x of xs) {
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7, 8, 1, true), mat); c1.rotation.x = -Math.PI / 2; c1.position.z = -0.35;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 8, 1, true), core); c2.rotation.x = -Math.PI / 2; c2.position.z = -0.2;
    g.add(c1, c2);
    g.position.set(x, spec.type === 'bus' ? 0.45 : 0.3, -spec.len / 2 - 0.02);
    g.visible = false; g.userData = { core: c2 };
    obj.group.add(g); out.push(g);
  }
  return out;
}
const FXS = { cut: 0, pop: 0, bov: 0, flameT: 0 };
function cfgFx(P, dt) {
  const sim = P.sim, fx = sim.fx;
  if (fx.cut !== FXS.cut) { FXS.cut = fx.cut; audio.cut(); }
  if (fx.pop !== FXS.pop) { FXS.pop = fx.pop; audio.pop(P.spec.type === 'bus' ? 1.2 : 1); FXS.flameT = 0.07; }
  if (fx.bov !== FXS.bov) { FXS.bov = fx.bov; audio.bov(); }
  FXS.flameT = Math.max(0, FXS.flameT - dt);
  const on = sim.nitroOn || FXS.flameT > 0;
  for (const f of P.obj.flames || []) {
    f.visible = on && !P.onFoot;
    if (on) { const k = sim.nitroOn ? 1 + Math.random() * 0.5 : 0.5 + Math.random() * 0.4; f.scale.set(1, 1, k); f.userData.core.visible = sim.nitroOn; }
  }
  if (sim.cfg.nitro && G.frame % 6 === 0) { const b = $('#pedal-nos'); if (b) { b.style.setProperty('--nos', Math.round(sim.nitroTank * 100) + '%'); b.classList.toggle('on', sim.nitroOn); } }
}
// 🛟 자율주행이 오래 꼼짝 못 할 때 (사고로 엉킨 차 · 모퉁이에 낀 버스): 먼저 둘레 차를 비키게 하고, 그래도 안 되면 노선 차로 가운데로 옮겨요
// 📟 '앞길 그림' 계기판에 보낼 둘레 차: 내 차 기준 [옆(오른쪽 +), 앞뒤(앞 +), 길이, 너비, 내 방향 속도, 표시, 몸 색(0xRRGGBB, 모르면 -1)] × 대수 · 차로 [왼쪽 수, 오른쪽 수, 일방통행] · 다음 정류장까지 m
const hexN = (c) => (typeof c === 'number' ? c : typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : -1);
function dashAround(P, sim) {
  const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading), out = [], py = P.y || 0;
  const add = (o, len, wid, v, ofx, ofz, tall, brk, col) => { if (out.length >= 112 || o.x === undefined) return; const dx = o.x - sim.x, dz = o.z - sim.z, al = dx * fx + dz * fz; if (al > 98 || al < -20) return; const lat = -dx * fz + dz * fx; if (Math.abs(lat) > 9.6) return; const hd = ofx * fx + ofz * fz; out.push(lat, al, len || 4.5, wid || 1.9, (v || 0) * hd, (tall ? 1 : 0) | (hd < -0.45 ? 2 : Math.abs(hd) < 0.45 ? 4 : 0) | (brk ? 8 : 0), hexN(col)); };
  for (const a of traffic.cars) { if (!a.active || Math.abs((a.y || 0) - py) > 3) continue; add(a, a.len, a.wid, a.v, a.fx, a.fz, a.isBus || a.len > 7, a.braking && a.v > 0.5, a.col); }
  const m = G.mission; if (m && m.obst) for (const q of m.obst) add(q, q.len, q.wid, 0, q.fx ?? fx, q.fz ?? fz, false, false, q.col);
  try { if (mp.active) for (const q of mp.agents()) add(q, q.len, q.wid, q.v, q.fx ?? Math.sin(q.heading || 0), q.fz ?? Math.cos(q.heading || 0), (q.len || 0) > 7, false, q.col); } catch (e) { /* 무시 */ }
  const r = G.road, L = r && r.link; let lanes = [0, 0, 1];
  if (L && r.lane !== undefined) { const same = L.dir.x * fx + L.dir.z * fz >= 0, k = Math.max(0, Math.min(L.n - 1, r.lane)); lanes = same ? [k, L.n - 1 - k, L.edge.oneway ? 1 : 0] : [L.n - 1 - k, k, 1]; }
  const A = m && m.ai, sd = A && m.state === 'drive' && Number.isFinite(A.routeDist) && A.routeDist > 0 && A.routeDist < 95 ? A.routeDist : 0;
  return { around: out, lanes, stopD: sd, isBus: P.spec.type === 'bus', col: hexN(P.spec.paint || P.spec.color || (m && m.route && m.route.color)) };
}
function unstick(dt, P, sim) {
  const k = G.stk || (G.stk = { x: sim.x, z: sim.z, t: 0, c: 0 }), m = G.mission, ld = autod.lead, w = ld && ld.who;
  if (Math.hypot(sim.x - k.x, sim.z - k.z) > 26 || (m && m.state && m.state !== 'drive' && m.state !== 'home')) { k.x = sim.x; k.z = sim.z; k.t = k.c = k.w = 0; return; } // (회송 길에서 끼었을 때도 풀어 줘요)
  if (autod.status === '신호 대기' || (w && ld.kind === 'car' && w.wait === true && (k.w = (k.w || 0) + dt) < 100) || G.adHold > 0) return; // 신호 · 신호에 밀린 줄은 그냥 기다림
  k.t += dt; k.c -= dt;
  if (k.t > 45 && k.c <= 0) {
    k.c = 12;
    for (const a of traffic.cars) if (a.active && !(a.v > 0.6) && Math.hypot(a.x - sim.x, a.z - sim.z) < P.len / 2 + 10 && !(a.stopD !== undefined && a.wait)) a.ghost = a.pass = 9;
  }
  const ux = G.unstickX, again = ux && Math.hypot(sim.x - ux.x, sim.z - ux.z) < 70, wall = ld && ld.kind === 'wall';
  if (k.t < (again ? 22 : wall ? 55 : 100)) return;
  k.t = again ? 5 : 40;
  (G.unstickLog || (G.unstickLog = [])).push([sim.x | 0, sim.z | 0, +sim.heading.toFixed(2), autod.status, ld && ld.kind, w && w.tag, autod.yard ? 'yard' : '']);
  if (autod.yard) { // 차고지 안에서 끼었으면: 나가는 길은 찻길 끝차로로, 들어오는 길은 세우는 칸으로
    const Y = autod.yard, e = Y.pts[Y.pts.length - 1], b = Y.pts[Math.max(0, Y.pts.length - 3)], h = Math.atan2(e.x - b.x, e.z - b.z); placePlayer(e.x, e.z, h, sim.level); sim.vl = 0; k.x = e.x; k.z = e.z; k.t = 0; for (const a of traffic.cars) if (a.active && Math.hypot(a.x - e.x, a.z - e.z) < P.len) a.ghost = a.pass = 9;
    toast('🛟 꼼짝 못 하게 끼어서 차로 가운데로 옮겨 드렸어요', 'info', 2600); G.unstickN = (G.unstickN || 0) + 1; return;
  }
  const rl = nav && nav.active && nav.route ? nav.route.links : m && m.route ? m.route.links : null; let L = autod.link; if (!L) return;
  let i = rl ? rl.indexOf(L) : -1, s0 = clamp((sim.x - L.from.x) * L.dir.x + (sim.z - L.from.z) * L.dir.z, 0, L.len), gone = 0;
  const free = (x, z, h) => {
    for (let o = -P.len / 2 + 1.3; o <= P.len / 2 - 1; o += 1.5) { const px = x + Math.sin(h) * o, pz = z + Math.cos(h) * o; if (blocked(px, pz) || staticHit(sim, px, pz, P.wid / 2 + 0.1, P.y)) return false; }
    for (const a of traffic.cars) if (a.active && !(a.ghost > 0) && Math.hypot(a.x - x, a.z - z) < (P.len + (a.len || 4.5)) / 2 + 1) return false;
    return !((m && m.obst) || []).some((a) => Math.hypot(a.x - x, a.z - z) < P.len / 2 + 5);
  };
  if (G.unstickX && Math.hypot(sim.x - G.unstickX.x, sim.z - G.unstickX.z) < 70) G.unstickX.n++; else G.unstickX = { x: sim.x, z: sim.z, n: 0 }; // 같은 자리에서 또 막히면 점점 더 앞으로
  s0 += Math.min(4, G.unstickX.n) * 24; while (rl && i >= 0 && L && s0 > L.len && rl[i + 1]) { s0 -= L.len; L = rl[++i]; }
  for (let hop = 0; hop < 5 && L; hop++) {
    for (let s = Math.max(s0, (L.s0 || 0) + 1); s < Math.min(L.len, L.s1 ?? L.len) - 1 && gone + s - s0 < 90; s += 4) {
      const lo = L.lo || 0, hi = L.hi ?? L.n - 1, ln = clamp(L.n - 1, lo, hi), q = lanePos(L, ln, s);
      if (!free(q.x, q.z, L.heading)) continue;
      const lv = sim.level; placePlayer(q.x, q.z, L.heading, lv); sim.vl = 0; k.x = q.x; k.z = q.z; k.t = 0;
      toast('🛟 꼼짝 못 하게 끼어서 차로 가운데로 옮겨 드렸어요', 'info', 2600); G.unstickN = (G.unstickN || 0) + 1; return;
    }
    gone += L.len - s0; s0 = 0; if (i < 0 || gone > 90) break; L = rl[++i];
  }
}
function placePlayer(x, z, h, level = 'surface') {
  const P = G.P;
  buildBuildingsNear(x, z, 700); try { landOf(mapTh(S.settings.mapTh, env ? env.nightF : 0), W.zoneOf, terrainH); mapBase.warm = 1; } catch (e) { /* 무시 */ } // 지도 땅 색은 미리 (달리다가 멈칫하지 않게)
  buildCorridorNear(x, z); buildRegionNear(x, z);
  P.sim.reset(x, z, h);
  P.sim.level = level;
  W.refY = undefined; W.prefE = null; W.lastE = null;
  P.y = levelAt(x, z, level).y;
  if (P.onFoot) exitFoot(true);
  G.camHeading = h; G.lookYaw = 0; G.lookPitch = 0;
  syncPlayerModel(0);
  snapCamera();
}

// ===================== 입력 =====================
const key = (...c) => c.some((k) => G.keys[k] || G.touch[k]);
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' && G.state === 'play' && mp && mp.active) { e.preventDefault(); openChat(); return; }
  if (G.keys[e.code]) return;
  G.keys[e.code] = true;
  if (stage && stage.on) { if (e.code === 'Escape') { stage.stop(); return; } if (e.code === 'ArrowRight' || e.code === 'Enter' || e.code === 'PageDown') { stage.next(); return; } if (e.code === 'ArrowLeft' || e.code === 'PageUp') { stage.prev(); return; } if (e.code === 'Space' || e.code === 'KeyB') { stage.pause(); return; } if (G.state === 'play') return; }
  if (photo.on && (e.code === 'Escape' || e.code === 'F2')) { photo.close(); return; }
  if (e.code === 'F2' && G.state === 'play') { e.preventDefault(); photo.open(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (G.state === 'play') pause();
    else if (G.state === 'pause' && (currentScreen() === 'pause' || e.code === 'Escape')) resume();
    return;
  }
  if (G.state !== 'play') return;
  action(e.code);
});
addEventListener('keyup', (e) => { G.keys[e.code] = false; if (e.code === 'KeyH') audio.horn(false); if (e.code === 'Tab') toggleBigMap(false); });
addEventListener('blur', () => { G.keys = {}; audio.horn(false); });

// 🎮 컨트롤러 버튼 → 키보드와 같은 일
const padIn = new PadInput();
const PAD_API = {
  press(code) {
    if (code === 'Escape') { if (G.state === 'play') pause(); else if (G.state === 'pause' && currentScreen() === 'pause') resume(); return; }
    if (G.state !== 'play') return;
    const P = G.P;
    if (P && !P.onFoot && G.cam !== 'free') {
      // 패들: 클러치를 안 밟아도 한 단씩 (반자동처럼)
      if ((code === 'KeyR' || code === 'KeyF') && P.sim.manual) return mShift(code === 'KeyR' ? 1 : -1, undefined, true);
      // 후진 ↔ 전진 (기어봉이 없는 핸들 · 게임패드용)
      if (code === 'PadRev') { if (P.sim.manual) mShift(0, P.sim.mg === -1 ? 1 : -1, true); else setGear(P.gearMode === 'R' ? (G.padDirect ? 'D' : 'auto') : 'R'); return; }
    }
    if (code !== 'PadRev') action(code);
  },
  release(code) { if (code === 'KeyH') audio.horn(false); },
};
padIn.onConnect = (gp) => { try { toast(`🎮 컨트롤러 연결됨 — ${String(gp.id).replace(/\s*\(.*\)\s*/, '').slice(0, 28)}${gp.mapping === 'standard' ? ' · 바로 운전할 수 있어요' : ' · 설정에서 핸들 · 페달을 맞춰 주세요'}`, 'good', 3800); } catch (e) { /* 무시 */ } };
function action(code) {
  const P = G.P;
  if (P && P.onFoot && transit && transit.key(code)) return;
  switch (code) {
    case 'KeyO': toggleAssist(1); break;
    case 'KeyU': toggleAssist(2); break;
    case 'Equal': case 'NumpadAdd': case 'BracketRight': if (autod.on) { autod.adjust(code === 'BracketRight' ? 1 : 5); assistToast(); } else kbKeepAdjust(code === 'BracketRight' ? 1 : 5); break;
    case 'Minus': case 'NumpadSubtract': case 'BracketLeft': if (autod.on) { autod.adjust(code === 'BracketLeft' ? -1 : -5); assistToast(); } else kbKeepAdjust(code === 'BracketLeft' ? -1 : -5); break;
    case 'Digit6': case 'Numpad6': kbKeepToggle(); break;
    case 'KeyT': if (autod.on) { autod.cycleGap(); assistToast(); } break;
    case 'KeyC': G.camMode = (G.camMode + 1) % CAMS.length; if (CAMS[G.camMode][0] === 'svm' && !hasOpt(P.own, 'svm')) G.camMode = (G.camMode + 1) % CAMS.length; G.lookYaw = 0; G.lookPitch = 0; if (CAMS[G.camMode][0] === 'free') { G.free.pos.copy(camera.position); G.free.yaw = P.sim.heading; G.free.pitch = -0.15; } toast('📷 ' + CAMS[G.camMode][1], 'info', 1200); break;
    case 'KeyL': P.lights = !P.lights; P.lightsAuto = false; toast(P.lights ? '💡 전조등 켜짐' : '전조등 꺼짐', 'info', 1000); break;
    case 'KeyZ': case 'Comma': P.hazard = false; P.blink = P.blink === -1 ? 0 : -1; P.blinkAcc = 0; if (autod.mode === 2 && P.blink === -1) { autod.requestLane(-1); toast('↖ 왼쪽 차로로 바꿀게요', 'info', 1200); } break;
    case 'KeyX': case 'Period': P.hazard = false; P.blink = P.blink === 1 ? 0 : 1; P.blinkAcc = 0; if (autod.mode === 2 && P.blink === 1) { autod.requestLane(1); toast('↗ 오른쪽 차로로 바꿀게요', 'info', 1200); } break;
    case 'KeyY': if (autod.on) { const on = autod.toggleAuto(G.road && G.road.limit); toast(on ? '🚦 제한속도 자동 맞춤 켜짐 (구간마다 속도를 바꿔요)' : '제한속도 자동 맞춤 꺼짐 — +/-로 속도를 정해요', 'info', 1800); } else kbKeepAuto(); break;
    case 'KeyV': P.hazard = !P.hazard; break;
    case 'KeyK': P.wiperManual = true; P.wiper = (P.wiper + 1) % 4; toast(['와이퍼 끔', '와이퍼 간헐 (INT)', '와이퍼 1단 (LO)', '와이퍼 2단 (HI)'][P.wiper], 'info', 1000); break;
    case 'KeyQ': if (P.spec.type === 'bus' && !P.spec.ev) { P.retarder = ((P.retarder || 0) + 1) % 5; toast(P.retarder ? `🛑 리타더 ${P.retarder}단 — 발을 떼면 엔진 쪽에서 감속해요` : '리타더 끔', 'info', 1200); retUI(); } break;
    case 'KeyH': audio.horn(true, P.spec.type === 'bus'); break;
    case 'Digit1': case 'Numpad1': door(0); break;
    case 'Digit2': case 'Numpad2': door(1); break;
    case 'KeyE': interact(); break;
    case 'KeyR': if (G.P && G.P.sim.manual && !G.P.onFoot && G.cam !== 'free') mShift(1); break;
    case 'KeyF': if (G.P && G.P.sim.manual && !G.P.onFoot && G.cam !== 'free') mShift(-1); break;
    case 'KeyI': engineButton(); break;
    case 'KeyB': P.park = !P.park; if (P.obj && P.obj.isBus && audio) { if (P.park) audio.airBrake(); else if (audio.airRelease) audio.airRelease(); } toast(P.park ? '🅿️ 사이드브레이크 채움' : '사이드브레이크 풂', 'info', 1000); break; // 버스: 공기 브레이크 "칙— 치이익" / 풀 때 "칙"
    case 'KeyJ': P.cabin = !P.cabin; toast(P.cabin ? '🔆 실내등 켜짐' : '실내등 꺼짐', 'info', 1000); break;
    case 'KeyG': { const order = ['auto', 'P', 'R', 'N', 'D']; setGear(order[(order.indexOf(P.gearMode) + 1) % order.length]); break; }
    case 'Digit0': toggleMute(); break;
    case 'Digit3': toggleBis(); break;
    case 'Digit4': toggleSky(); break;
    case 'Digit5': toggleCamv(); break;
    case 'KeyM': G.mirrorsOn = !G.mirrorsOn; S.settings.mirrors = G.mirrorsOn; save(); toast(G.mirrorsOn ? '🪞 거울 · 어라운드뷰 켜짐' : '🪞 거울 · 어라운드뷰 꺼짐 — 앞이 넓게 보여요', 'info', 1200); break;
    case 'Tab': toggleBigMap(true); break;
    case 'KeyN': openNav(); break;
    case 'F1': case 'Slash': pause(); show('help'); break;
  }
}
function door(i) {
  const P = G.P;
  if (!P.obj.doors.length || P.onFoot) return;
  const d = P.obj.doors[i] || P.obj.doors[0];
  if (d.target === 0 && P.sim.kmh > 3) return toast('🚫 달리는 중에는 문을 열 수 없어요', 'warn', 1500);
  d.target = d.target ? 0 : 1;
  audio.door(!!d.target, d !== P.obj.doors[0]);
}
function openNav() { if (G.state !== 'play') return; G.state = 'pause'; audio.engine({ on: false }); audio.horn(false); toggleBigMap(false); show('nav'); }
function onSpeedCamera(c, kmh) {
  const over = Math.round(kmh - c.limit);
  const amt = over > 40 ? 90000 : over > 20 ? 60000 : 30000;
  const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  audio.beep && audio.beep();
  fine(amt, `📸 과속 단속 카메라! 제한 ${c.limit}km/h · ${Math.round(kmh)}km/h (+${over})`, '📸 과속 단속 카메라');
}
$('#bigmap').addEventListener('click', () => toggleBigMap(false)); // 지도를 누르면 닫혀요
function toggleBigMap(on) { G.bigMap = on; G.bigMapNow = on; $('#bigmap').classList.toggle('hidden', !on); } // 열자마자 바로 그림 (느린 기기에서 빈 지도가 잠깐 보이지 않게)

$('#btn-pause').onclick = () => pause();
$('#btn-nav').onclick = () => openNav();
$('#p-nav').onclick = () => show('nav');
$('#btn-scc').onclick = () => { if (G.state === 'play') action('KeyO'); };
$('#btn-auto').onclick = () => { if (G.state === 'play') action('KeyU'); };
$('#adas').onclick = (e) => { if (e.target.closest('[data-ad]')) return; if (G.state === 'play' && autod.on) { autod.cycleGap(); assistToast(); } };
$('#prompt').onclick = () => { if (G.state === 'play' && G.P) interact(); };
// 👆 가게 안에서 사람(직원 · 손님)을 콕 누르면 "어딜 만져!" — 직접 녹음한 파일(snd/touch.mp3)이 있으면 그 소리, 없으면 글자 읽어 주는 기계 목소리
{
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(); let dn = null, coolT = 0, clip, clipOk = null;
  const LINES = ['어딜 만져!', '아야! 어딜 만져!', '어딜 만져! 주문은 계산대에서 해 주세요~'];
  renderer.domElement.addEventListener('pointerdown', (e) => { dn = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    const d = dn; dn = null; if (!d || G.state !== 'play' || !G.shop || !G.shop.room || !G.shop.room.people) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 450 || performance.now() < coolT) return; // 끌기 · 길게 누르기는 빼고 '콕'만
    const r = renderer.domElement.getBoundingClientRect(); nd.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(nd, camera);
    if (!ray.intersectObjects(G.shop.room.people, true).length) return;
    coolT = performance.now() + 1400; const line = LINES[(Math.random() * LINES.length) | 0]; toast('💬 ' + line, 'info', 1600);
    const tts = () => { if (audio.speak) audio.speak(line); };
    if (clipOk === false || audio.muted) { if (!audio.muted) tts(); return; }
    try { if (!clip) { clip = new Audio('snd/touch.mp3'); clip.addEventListener('error', () => { clipOk = false; tts(); }, { once: true }); clip.addEventListener('canplaythrough', () => { clipOk = true; }, { once: true }); } clip.currentTime = 0; clip.volume = Math.min(1, (audio.vol ?? 0.8)); const pr = clip.play(); if (pr && pr.catch) pr.catch(() => { if (clipOk !== true) { clipOk = false; tts(); } }); } catch (err) { clipOk = false; tts(); }
  });
}
$('#hint').style.pointerEvents = 'auto'; $('#hint').onclick = () => { if (G.state === 'play' && G.P && /^👆/.test($('#hint').textContent)) interact(); }; // 태블릿: 알림을 눌러도 돼요
$('#nav-stop').onclick = () => { if (nav) { nav.stop(); G.navKey = 'user-stopped'; } };
$('#camname').onclick = () => { if (G.state === 'play') action('KeyC'); };
$('#btn-help').onclick = () => { pause(); show('help'); };
// 🔊 소리 끄기 / 켜기 (게임 중 버튼 · 메뉴 버튼 · 0키)
function applyMute() {
  const m = !!S.settings.mute;
  audio.setMuted(m);
  for (const id of ['#btn-mute', '#t-mute']) { const b = $(id); if (b) { b.innerHTML = (m ? '🔇' : '🔊') + (id === '#btn-mute' ? '<small>소리</small>' : ''); b.classList.toggle('off', m); } }
}
function toggleMute() { S.settings.mute = !S.settings.mute; applyMute(); saveSoon(); toast(S.settings.mute ? '🔇 소리를 껐어요' : '🔊 소리를 켰어요', 'info', 1200); }
$('#btn-mute').onclick = (e) => { e.stopPropagation(); toggleMute(); };
$('#t-mute').onclick = () => toggleMute();
applyMute();
// 🚏 버스 위치 패널 (BIS)
const bis = new BisPanel();
let stopBis = null;
function toggleBis() {
  if (!(G.mission && G.mission.gap)) { toast('🚏 버스 위치(BIS)는 버스 노선 운행 중에 볼 수 있어요', 'info', 2200); bis.toggle(false); return; }
  const on = bis.toggle(); $('#btn-bis').classList.toggle('on', on);
}
$('#btn-bis').onclick = (e) => { e.stopPropagation(); toggleBis(); };
// 📟 계기판 종류 고르기 (버스): 회사 버스는 설정에, 내 버스는 그 버스에 저장 · 고르면 바로 바뀜
const CLU_ACC = [['기본', ''], ['주황', '#ff5a1a'], ['빨강', '#ff3a2a'], ['흰색', '#ffffff'], ['노랑', '#ffd23a'], ['하늘', '#36d1ff'], ['민트', '#2ee0b8'], ['연두', '#9cff4a'], ['분홍', '#ff6ab0']];
function curClu() { const P = G.P, o = P && P.own; return (o && o.uid > 0 && o.busCfg && o.busCfg.cluster) || S.settings.busCluster || {}; }
function setClu(patch) {
  const P = G.P; if (!P || !P.obj || !P.obj.dashMesh) { toast('🚌 버스를 운전할 때 바꿀 수 있어요 (승용차는 차고 → 옵션)', 'info', 2200); return; }
  const cfg = { layout: cluLay(curClu()), ...curClu(), ...patch }; for (const k of Object.keys(cfg)) if (cfg[k] === '') delete cfg[k];
  const o = P.own;
  if (o && o.uid > 0 && ownedBy(o.uid)) { const real = ownedBy(o.uid); real.busCfg = { ...(real.busCfg || {}), cluster: cfg }; o.busCfg = real.busCfg; }
  else S.settings.busCluster = cfg;
  swapBusCluster(P.obj, cfg); save(); renderClu();
}
// 🧩 계기판 만들기: ① 배치 ② 눈금 모양 ③ 바늘 ④ 눈금 표시 ⑤ 색 테마 ⑥ 바늘 색 — 고를 때마다 위 미리보기 · 실제 계기판이 바로 바뀜
const CLU_ICON = {
  neo: '<path d="M7 19a8 8 0 1 1 13 0M40 19a8 8 0 1 1 13 0"/><rect x="24" y="7" width="12" height="12" rx="2"/>',
  wing: '<path d="M12 22Q2 13 12 4M48 22Q58 13 48 4"/><path d="M24 8h5v10M35 8h-5M36 8v10"/>',
  lane: '<path d="M26 4L16 23M34 4l10 19M30 6v3M30 12v4M30 19v4"/><rect x="3" y="7" width="9" height="12" rx="1.5"/><rect x="48" y="7" width="9" height="12" rx="1.5"/>',
  mini: '<path d="M8 6h7v14M19 6h7v7h-7v7h7M33 4v18M39 8h16M39 13h11M39 18h13"/>',
  twin: '<circle cx="14" cy="13" r="9"/><circle cx="46" cy="13" r="9"/><rect x="25" y="9" width="10" height="9" rx="1.5"/>',
  center: '<circle cx="9" cy="14" r="6.5"/><circle cx="51" cy="14" r="6.5"/><rect x="19" y="4" width="22" height="18" rx="2"/>',
  big: '<circle cx="28" cy="13" r="11"/><circle cx="8" cy="15" r="6"/><rect x="45" y="8" width="12" height="11" rx="1.5"/>',
  screen: '<rect x="3" y="3" width="54" height="20" rx="3"/><path d="M8 8h44" stroke-dasharray="3 2"/><path d="M10 13h7v6h-7zM20 13h7v6h-7z"/><rect x="33" y="11" width="12" height="9" rx="1.5"/>',
  free: '<circle cx="12" cy="10" r="7"/><circle cx="44" cy="16" r="8"/><rect x="22" y="13" width="11" height="9" rx="1.5"/><path d="M30 3l3 3-3 3M33 6h-7" stroke-width="1.2"/>',
  strip: '<rect x="3" y="4" width="54" height="8" rx="2"/><path d="M8 12v-4M16 12v-3M24 12v-4M32 12v-3M40 12v-4M48 12v-3"/><circle cx="12" cy="19" r="4.5"/><rect x="24" y="15" width="12" height="8" rx="1.5"/>',
};
let cluPrevT = 0, cluSel = 'sp';
const CLU_ITEMS = [['sp', '속도계'], ['rp', '회전계'], ['a1', '공기압 1'], ['a2', '공기압 2'], ['lcd', '가운데 화면']];
// 내 마음대로 배치의 자리 (없으면 지금 고른 배치 — 통 화면 · 띠는 둥근 두 개 — 에서 시작)
function cluPos(c) {
  const base = CLU_LAY[c.layout] && c.layout !== 'screen' && c.layout !== 'strip' ? CLU_LAY[c.layout] : CLU_LAY.twin, out = {};
  for (const [k] of CLU_ITEMS) { const v = c.pos && Array.isArray(c.pos[k]) && c.pos[k].length === 3 ? c.pos[k] : (base[k][2] ? base[k] : CLU_LAY.twin[k]); out[k] = v.map(Number); }
  if (!c.pos) for (const k of ['a1', 'a2']) if (!base[k][2]) out[k] = [CLU_LAY.twin[k][0], CLU_LAY.twin[k][1], 0];
  return out;
}
function renderClu() {
  const c = curClu(), el = $('#clupanel');
  const seg = (key, list, def, title) => `<div class="clu-step"><b>${title}</b><div class="clu-row">${list.map(([v, n]) => `<button class="${String(c[key] ?? def) === String(v) ? 'sel' : ''}" data-co="${key}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
  const row = (key, list, def) => `<div class="clu-row">${list.map(([v, n]) => `<button class="${String(c[key] ?? def) === String(v) ? 'sel' : ''}" data-co="${key}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const open = el.querySelector('.clu-det') && el.querySelector('.clu-det').open, top = el.scrollTop;
  el.innerHTML = `<div class="sw-head">📟 계기판 만들기 <small>하나씩 골라 조립해요</small><button class="clu-rand" title="아무렇게나 섞기">🎲 섞기</button>${S.settings.cluOld ? '<button class="clu-old" title="전에 만들어 쓰던 계기판으로">↩ 전 계기판</button>' : ''}<button class="clu-x">✕</button></div>
    <canvas class="clu-prev${c.layout === 'free' ? ' free' : ''}" width="512" height="200"></canvas>
    ${c.layout === 'free' ? `<div class="clu-free"><small>👆 위 그림에서 계기를 손가락으로 끌어 옮겨요</small><div class="clu-row">${CLU_ITEMS.map(([k, n]) => `<button class="${cluSel === k ? 'sel' : ''}" data-fi="${k}">${n}${cluPos(c)[k][2] > (k === 'lcd' ? 0.05 : 8) ? '' : ' ✕'}</button>`).join('')}</div><div class="clu-row"><button data-fz="-1">－ 작게</button><button data-fz="1">＋ 크게</button><button data-fh>${cluPos(c)[cluSel][2] > (cluSel === 'lcd' ? 0.05 : 8) ? '🙈 숨기기' : '👀 보이기'}</button><button data-fr>↺ 처음 자리</button></div></div>` : ''}
    <div class="clu-step"><b>① 배치</b><div class="clu-lay">${CL_OPTS.layout.map(([v, n, d]) => `<button class="${cluLay(c) === v ? 'sel' : ''}" data-co="layout" data-v="${v}"><svg viewBox="0 0 60 26" fill="none" stroke="currentColor" stroke-width="1.6">${CLU_ICON[v]}</svg><b>${n}</b><small>${d}</small></button>`).join('')}</div></div>
    ${seg('sweep', CL_OPTS.sweep, 'round', '② 눈금 모양')}${seg('needle', CL_OPTS.needle, 'point', '③ 바늘')}${seg('ticks', CL_OPTS.ticks, 'line', '④ 눈금 표시')}
    <div class="clu-step"><b>⑤ 색 테마</b><div class="clu-row">${BUS_CLUSTERS.map((k) => `<button class="${(c.style || (/^(neo|wing|lane|mini)$/.test(cluLay(c)) ? 'neo' : 'analog')) === k.id ? 'sel' : ''}" data-cs="${k.id}" title="${k.d}">${k.name.replace(/ \(.*\)/, '')}</button>`).join('')}</div></div>
    <div class="clu-step"><b>⑥ 바늘 · 막대 색</b><div class="clu-acc">${CLU_ACC.map(([n, h]) => `<button class="${(c.accent || '') === h ? 'sel' : ''}" data-ca="${h}" title="${n}"><i style="background:${h || 'conic-gradient(#ff5a1a, #36d1ff, #9cff4a, #ff5a1a)'}"></i></button>`).join('')}<label class="clu-pick" title="아무 색이나 직접 고르기">🎨<input type="color" data-cc="accent" value="${c.accent || '#ff5a1a'}"></label></div></div>
    <details class="clu-det"${open ? ' open' : ''}><summary>⑦ 더 자세히 (막대 · 큰 숫자 · 글씨 · 화면 색)</summary><div class="clu-more">${row('mode', CL_OPTS.mode, '') + row('big', CL_OPTS.big, '') + row('max', CL_OPTS.max, 120) + row('font', CL_OPTS.font, 'norm') + row('lcd', CL_OPTS.lcd, '') + row('air', CL_OPTS.air, 1) + row('glow', CL_OPTS.glow, '')}
      <div class="clu-row">${[['face', '판', '#101113'], ['rim', '테두리', '#8d959c'], ['tick', '눈금', '#f2f2ee'], ['house', '바탕', '#1d1f22'], ['lcdbg', '화면', '#050607'], ['lcdfg', '화면 글씨', '#ffffff']].map(([k, n, d]) => `<label>${n}<input type="color" data-cc="${k}" value="${c[k] || d}"></label>`).join('')}<button data-ccr>색 처음대로</button></div>
      <div class="clu-row"><label class="clu-txt">✏️ 계기판에 쓸 글씨 <input type="text" maxlength="14" data-cl value="${(c.label || '').replace(/"/g, '&quot;')}" placeholder="예: 우리 버스 28번"></label></div></div></details>`;
  el.scrollTop = top;
  $$('#clupanel [data-co]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const v = b.dataset.v; if (b.dataset.co === 'layout' && v === 'free') { const cur = curClu(); setClu({ layout: 'free', pos: cur.pos || cluPos({ ...cur, pos: null }) }); } else setClu({ [b.dataset.co]: v }); });
  $$('#clupanel [data-cc]').forEach((inp) => { inp.onclick = (e) => e.stopPropagation(); inp.onchange = () => setClu({ [inp.dataset.cc]: inp.value }); });
  const rb = $('#clupanel [data-ccr]'); if (rb) rb.onclick = (e) => { e.stopPropagation(); setClu({ face: '', rim: '', tick: '', house: '', lcdbg: '', lcdfg: '' }); };
  const li = $('#clupanel [data-cl]'); if (li) { li.onclick = (e) => e.stopPropagation(); li.onkeydown = (e) => e.stopPropagation(); li.onchange = () => setClu({ label: li.value.trim() }); }
  // 🖐️ 내 마음대로: 계기 고르기 · 크기 · 숨기기 · 처음 자리 + 미리보기에서 끌어 옮기기
  $$('#clupanel [data-fi]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); cluSel = b.dataset.fi; renderClu(); });
  const posSet = (fn) => { const p = cluPos(curClu()); fn(p); setClu({ layout: 'free', pos: p }); };
  $$('#clupanel [data-fz]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const d = +b.dataset.fz; posSet((p) => { const it = p[cluSel]; if (cluSel === 'lcd') it[2] = clamp(+(Math.max(0.5, it[2]) + d * 0.1).toFixed(2), 0.5, 1.6); else it[2] = clamp(Math.max(30, it[2]) + d * 12, 30, 196); }); });
  { const hb = $('#clupanel [data-fh]'); if (hb) hb.onclick = (e) => { e.stopPropagation(); posSet((p) => { const it = p[cluSel], on = it[2] > (cluSel === 'lcd' ? 0.05 : 8); it[2] = on ? 0 : CLU_LAY.twin[cluSel][2]; }); }; }
  { const fr = $('#clupanel [data-fr]'); if (fr) fr.onclick = (e) => { e.stopPropagation(); setClu({ layout: 'free', pos: JSON.parse(JSON.stringify({ sp: CLU_LAY.twin.sp, rp: CLU_LAY.twin.rp, a1: CLU_LAY.twin.a1, a2: CLU_LAY.twin.a2, lcd: CLU_LAY.twin.lcd })) }); }; }
  { const cv = $('#clupanel .clu-prev.free');
    if (cv) {
      let drag = null, last = 0;
      const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1024, (e.clientY - r.top) / r.height * 400]; };
      cv.onpointerdown = (e) => {
        e.stopPropagation(); e.preventDefault(); const [x, y] = at(e), p = cluPos(curClu()); let best = null, bd = 1e9;
        for (const [k] of CLU_ITEMS) { const it = p[k]; let d; if (k === 'lcd') { if (it[2] <= 0.05) continue; const cx = it[0] + 120 * it[2], cy = it[1] + 101 * it[2]; d = Math.abs(x - cx) < 126 * it[2] && Math.abs(y - cy) < 107 * it[2] ? 20 : 1e9; } else { if (it[2] <= 8) continue; d = Math.hypot(x - it[0], y - it[1]); if (d > Math.max(46, it[2])) d = 1e9; else d = it[2]; } if (d < bd) { bd = d; best = k; } }
        if (!best) return;
        cluSel = best; drag = { k: best, p, ox: x - p[best][0], oy: y - p[best][1] }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      };
      cv.onpointermove = (e) => {
        if (!drag) return; e.preventDefault(); const [x, y] = at(e), it = drag.p[drag.k];
        it[0] = Math.round(clamp(x - drag.ox, drag.k === 'lcd' ? 0 : 20, drag.k === 'lcd' ? 1024 - 240 * it[2] : 1004)); it[1] = Math.round(clamp(y - drag.oy, drag.k === 'lcd' ? 0 : 20, drag.k === 'lcd' ? 400 - 202 * it[2] : 380));
        const now = performance.now(); if (now - last < 70) return; last = now;
        const P = G.P; if (P && P.obj && P.obj.dashMesh) { swapBusCluster(P.obj, { ...curClu(), layout: 'free', pos: drag.p }); P.obj.dash.draw({ kmh: P.sim.kmh, rpm: P.sim.rpm, gear: 'D', fuel: P.own.fuel }); cluPreview(); }
      };
      const up = () => { if (!drag) return; const p = drag.p; drag = null; setClu({ layout: 'free', pos: p }); };
      cv.onpointerup = up; cv.onpointercancel = up;
    }
  }
  $$('#clupanel [data-cs]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); setClu({ style: b.dataset.cs }); });
  $$('#clupanel [data-ca]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); setClu({ accent: b.dataset.ca }); });
  { const ob = $('#clupanel .clu-old'); if (ob) ob.onclick = (e) => { e.stopPropagation(); const o = S.settings.cluOld, cur = curClu(); S.settings.cluOld = { layout: cluLay(cur), ...cur }; const P = G.P; if (P && P.own) { for (const k of Object.keys(cur)) delete cur[k]; setClu({ layout: cluLay(o), ...o }); } }; }
  $('#clupanel .clu-x').onclick = (e) => { e.stopPropagation(); toggleClu(false); };
  $('#clupanel .clu-rand').onclick = (e) => { // 🎲 아무렇게나 섞어서 새 계기판
    e.stopPropagation(); const rnd = (a) => a[Math.floor(Math.random() * a.length)];
    setClu({ layout: rnd(CL_OPTS.layout)[0], sweep: rnd(CL_OPTS.sweep)[0], needle: rnd(CL_OPTS.needle)[0], ticks: rnd(CL_OPTS.ticks)[0], style: rnd(BUS_CLUSTERS).id, accent: rnd(CLU_ACC)[1], mode: '', big: '' });
  };
  cluPreview();
}
function cluPreview() { // 미리보기: 지금 버스 계기판 그림을 그대로 줄여 보여 줌
  const cv = $('#clupanel .clu-prev'), P = G.P, d = P && P.obj && P.obj.dash; if (!cv) return;
  const g = cv.getContext('2d');
  if (!d || !d.tex || !d.tex.image) { g.fillStyle = '#111418'; g.fillRect(0, 0, 512, 200); g.fillStyle = '#9aa4ae'; g.font = '700 15px sans-serif'; g.textAlign = 'center'; g.fillText('버스를 운전할 때 볼 수 있어요', 256, 104); return; }
  try { g.drawImage(d.tex.image, 0, 0, 512, 200); } catch (e) { /* 무시 */ }
}
function toggleClu(on) {
  const el = $('#clupanel'); const show = on ?? el.classList.contains('hidden'); el.classList.toggle('hidden', !show); $('#btn-clu').classList.toggle('on', show);
  clearInterval(cluPrevT); if (show) { renderClu(); cluPrevT = setInterval(cluPreview, 220); }
}
$('#btn-clu').onclick = (e) => { e.stopPropagation(); toggleClu(); };
// 📹 후방 카메라 · 서라운드뷰
const camv = { on: false, forced: false, dist: null };
const sidec = new SideCam(renderer, overlay, LITE);
function toggleCamv() { camv.forced = !camv.forced; $('#btn-cam360').classList.toggle('on', camv.forced); toast(camv.forced ? '📹 후방 카메라 · 서라운드뷰 켜짐' : '📹 카메라 꺼짐 (후진 R에서는 자동으로 켜져요)', 'info', 1600); }
$('#btn-cam360').onclick = (e) => { e.stopPropagation(); toggleCamv(); };
// 🌦️ 시간 · 날씨 바로 바꾸기 (발표할 때 좋아요)
const skyPop = document.createElement('div'); skyPop.id = 'skypop'; skyPop.className = 'hidden';
skyPop.innerHTML = `<div class="sp-row">${[['🌅', '아침', 7], ['☀️', '낮', 13], ['🌇', '노을', 18.2], ['🌙', '밤', 22]].map(([i, n, h]) => `<button data-h="${h}">${i}<small>${n}</small></button>`).join('')}</div>
  <div class="sp-row">${[['☀️', '맑음', 'clear'], ['☁️', '흐림', 'cloudy'], ['🌧️', '비', 'rain'], ['⛈️', '폭우', 'storm'], ['❄️', '눈', 'snow'], ['🌫️', '안개', 'fog']].map(([i, n, w]) => `<button data-w="${w}">${i}<small>${n}</small></button>`).join('')}</div>`;
document.body.appendChild(skyPop);
function toggleSky(v) { const on = v === undefined ? skyPop.classList.contains('hidden') : v; if (on) skyMark(); skyPop.classList.toggle('hidden', !on); $('#btn-sky').classList.toggle('on', on); }
// 태블릿 브라우저에서 click이 안 오는 경우가 있어 손을 뗄 때(pointerup) 바로 처리 + click은 중복 막기
let skyT = 0;
const skyBtn = (e) => { e.stopPropagation(); e.preventDefault(); if (performance.now() - skyT < 350) return; skyT = performance.now(); toggleSky(); };
$('#btn-sky').addEventListener('pointerup', skyBtn); $('#btn-sky').addEventListener('click', skyBtn);
let skyPT = 0;
const skyPick = (e) => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b || !env) return;
  e.preventDefault(); if (performance.now() - skyPT < 350) return; skyPT = performance.now();
  toast(b.dataset.h ? `${b.textContent.trim()} 시간으로 바꿨어요` : `날씨: ${b.textContent.trim()}`, 'info', 1200);
  if (b.dataset.h) { S.settings.realTime = false; env.hour = +b.dataset.h; S.world.hour = env.hour; }
  if (b.dataset.w && WEATHER_OK(b.dataset.w)) { env.setWeather(b.dataset.w); S.world.weather = b.dataset.w; }
  if (G.P) G.P.lights = env.hour > 19 || env.hour < 6.3 || ['rain', 'storm', 'fog'].includes(env.weather);
  renderer.shadowMap.needsUpdate = true; saveSoon(); skyMark();
};
function skyMark() { if (!env) return; skyPop.querySelectorAll('[data-h]').forEach((x) => x.classList.toggle('on', Math.abs(+x.dataset.h - env.hour) < 0.6)); skyPop.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', x.dataset.w === env.weather)); }
skyPop.addEventListener('pointerup', skyPick); skyPop.addEventListener('click', skyPick);
skyPop.addEventListener('pointerdown', (e) => e.stopPropagation());
function WEATHER_OK(w) { try { env.setWeather(w); return env.weather === w; } catch (e) { return false; } }
// 🏅 업적
const ach = new Achievements(S, (...a) => toast(...a), audio);
$('#t-ach').onclick = () => modal(ach.html());
// 🎤 무대 시연 · 🧒 쉬운 운전
$('#t-stage').onclick = () => { if (!app.ready) return app.whenReady(() => makeStage().start()); makeStage().start(); };
function applyEasy() { const b = $('#t-easy'); if (b) b.classList.toggle('on', !!S.settings.easy); document.body.classList.toggle('easy', !!S.settings.easy); }
// 쉬운 첫 화면: 큰 버튼 3개
document.body.classList.toggle('tfull', !!S.settings.tfull);
$('#btn-bc').onclick = () => { audio.init(); BC().toggle(); };
// 🎛 운전석 스위치판 (실제 버스 왼쪽 콘솔처럼): 문 · 하차벨 해제 · 닐링 · 실내등 · 비상등 · 행선지판 · 안내방송
const curSign = () => (G.mission ? G.mission.signMode : G.signMode) || 'route';
const SIGN_MODES = [['route', '🚌 노선'], ['turn', '🔄 회차'], ['end', '⛔ 운행종료'], ['depot', '🅿️ 회송'], ['charter', '🎫 전세'], ['test', '🔧 시운전']];
function applySign(mode) {
  const P = G.P, o = P && P.obj; if (!o || !o.setSign) return;
  const R = (G.mission && G.mission.route) || G.routeForSign;
  G.signMode = mode; if (G.mission) G.mission.signMode = mode;
  if (mode === 'route' && R) o.setSign(R.id, R.dest, R.color);
  else if (mode === 'turn') o.setSign(R ? R.id : '회차', '회차', R ? R.color : '#d97a00');
  else if (mode === 'end') o.setSign('운행종료', '죄송합니다', '#555');
  else if (mode === 'depot' || (mode === 'route' && !R)) o.setSign('회송', '차고지 입고', '#555');
  else if (mode === 'charter') o.setSign('전세', '단체 운행', '#8a5cc6');
  else if (mode === 'test') o.setSign('시운전', '', '#555');
}
function swRender() {
  const el = $('#swpanel'); if (!el || el.classList.contains('hidden')) return;
  const P = G.P, o = P.obj, d0 = o.doors[0], d1 = o.doors[1] || o.doors[0], m = G.mission;
  const sm = SIGN_MODES.find((x) => x[0] === curSign()) || SIGN_MODES[0];
  const B = (id, ic, lab, on, sub = '') => `<button data-sw="${id}" class="${on ? 'on' : ''}"><i class="lamp"></i><b>${ic}</b><span>${lab}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
  el.querySelector('.sw-grid').innerHTML =
    B('d0', '🚪', '앞문', d0 && d0.target > 0, '1') + B('d1', '🚪', '뒷문', d1 && d1 !== d0 && d1.target > 0, '2') +
    B('bell', '🔕', '하차벨 해제', !!P.bell) + B('kneel', '⬇', '닐링', !o.kneelOff, o.kneelOff ? '끔' : '자동') +
    B('cabin', '💡', '실내등', !!P.cabin, 'J') + B('haz', '⚠', '비상등', !!P.hazard, 'V') +
    B('sign', '🪧', '행선지판', curSign() !== 'route', sm[1]) + B('ann', '📢', '안내방송', false, m && m.stop ? m.stop.name : '');
}
function swPress(id) {
  const P = G.P, m = G.mission; audio.init(); audio.tone(2400, 0.03, 'square', 0.03);
  if (id === 'd0') door(0); else if (id === 'd1') door(1);
  else if (id === 'bell') { if (m) m.bellMute = true; P.bell = false; toast('🔕 하차벨 표시를 껐어요', 'info', 1200); }
  else if (id === 'kneel') { P.obj.kneelOff = !P.obj.kneelOff; toast(P.obj.kneelOff ? '닐링 끔 — 문 열어도 차체를 안 낮춰요' : '닐링 자동 — 문 열면 문 쪽 차체를 낮춰요', 'info', 1600); }
  else if (id === 'cabin') { P.cabin = !P.cabin; }
  else if (id === 'haz') { P.hazard = !P.hazard; }
  else if (id === 'sign') { const i = SIGN_MODES.findIndex((x) => x[0] === curSign()); const nx = SIGN_MODES[(i + 1) % SIGN_MODES.length]; applySign(nx[0]); toast(`🪧 행선지판: ${nx[1]}`, 'info', 1500); }
  else if (id === 'ann') { if (m && m.announce) m.announce(false); }
  swRender();
}
// 🎵 음악 플레이어
const mp3 = new MusicPlayer(audio);
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function mpRender() {
  const el = $('#musicp'), s = mp3.song;
  $('#np-pill').classList.toggle('hidden', !mp3.playing && !mp3.pausedAt);
  $('#np-pill .np-t').textContent = `${s.t} · ${s.a}`;
  $('#np-pill [data-mp=toggle]').textContent = mp3.playing ? '⏸' : '▶';
  $('#btn-music').classList.toggle('on', mp3.playing);
  if (el.classList.contains('hidden')) return;
  el.querySelector('.mp-now').innerHTML = `<div class="mp-art" style="--h:${(mp3.i * 57) % 360}">♪</div><div><b>${s.t}</b><span>${s.a} · ${s.mood}</span></div>`;
  el.querySelector('[data-mp=toggle]').textContent = mp3.playing ? '⏸' : '▶';
  el.querySelector('.mp-list').innerHTML = SONGS.map((x, i) => `<button data-song="${i}" class="${i === mp3.i ? 'cur' : ''}"><i>${i === mp3.i && mp3.playing ? '🔊' : i + 1}</i><b>${x.t}</b><span>${x.a}</span></button>`).join('');
  mpTick();
}
function mpTick() {
  const el = $('#musicp'); if (el.classList.contains('hidden')) return;
  const p = mp3.pos, d = mp3.dur;
  el.querySelector('.mp-bar i').style.width = (100 * p / d).toFixed(1) + '%';
  el.querySelector('.mp-time').textContent = `${fmtT(p)} / ${fmtT(d)}`;
}
mp3.onChange = mpRender; mp3.onTick = () => { if (G.frame % 2 === 0) mpTick(); };
function mpCmd(c) { if (c === 'toggle') { if (!mp3.playing) { try { BC().stopMusic(); } catch (e) { /* */ } } mp3.toggle(); } else if (c === 'next') mp3.next(); else if (c === 'prev') mp3.prev(); mpRender(); }
$('#btn-music').onclick = () => { audio.init(); $('#musicp').classList.toggle('hidden'); mpRender(); };
$('#musicp').addEventListener('click', (e) => { const b = e.target.closest('[data-mp]'), sg = e.target.closest('[data-song]'); if (e.target.closest('.mp-x')) { $('#musicp').classList.add('hidden'); return; } if (b) mpCmd(b.dataset.mp); if (sg) { try { BC().stopMusic(); } catch (er) { /* */ } mp3.pausedAt = 0; mp3.play(+sg.dataset.song); } });
$('#musicp .mp-vol').oninput = (e) => mp3.setVol(+e.target.value);
$('#np-pill').addEventListener('click', (e) => { const b = e.target.closest('[data-mp]'); if (b) mpCmd(b.dataset.mp); else { $('#musicp').classList.remove('hidden'); mpRender(); } });
// 🧹 간단 화면 (기본): 꼭 필요한 것만 — 길 이름 · 다음 정류장 · 지도 · 속도. 음악 · 스위치판은 ⋯ 안으로, 리타더는 아래 ▼ 안으로
function applyHudSimple() {
  const on = S.settings.hudSimple !== false, tr = $('#topRight'), more = $('#tr-more');
  document.body.classList.toggle('hud-s', on);
  for (const id of on ? ['btn-sw', 'btn-music'] : ['btn-music', 'btn-sw']) { const b = document.getElementById(id); if (!b) continue; if (on) more.prepend(b); else tr.insertBefore(b, more); }
  const hb = $('#btn-hud'); if (hb) hb.classList.toggle('on', !on);
}
applyHudSimple();
$('#btn-hud').onclick = () => { S.settings.hudSimple = S.settings.hudSimple === false; save(); applyHudSimple(); toast(S.settings.hudSimple ? '🧹 간단 화면 — 꼭 필요한 것만 보여요' : '🔎 자세한 화면 — 모든 정보를 보여요', 'info', 2200); };
$('#btn-more').onclick = () => { const m = $('#tr-more'); m.classList.toggle('hidden'); $('#btn-more').classList.toggle('on', !m.classList.contains('hidden')); if (m.classList.contains('hidden')) { $('#tr-xtra').classList.add('hidden'); $('#btn-xtra').classList.remove('on'); } };
// ＋: 덜 쓰는 버튼(크루즈 · 배차 · 방송 · 버스 위치 · 도움말)은 한 번 더 눌러야 나와요 — 평소엔 5개만
$('#btn-xtra').onclick = () => { const m = $('#tr-xtra'); m.classList.toggle('hidden'); $('#btn-xtra').classList.toggle('on', !m.classList.contains('hidden')); $('#btn-xtra').innerHTML = m.classList.contains('hidden') ? '＋<small>더 많이</small>' : '－<small>접기</small>'; };
// 간단 화면: ⋯ 상자에서 하나를 고르면 상자는 닫혀요 (고른 창을 가리지 않게)
$('#tr-more').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !document.body.classList.contains('hud-s') || b.id === 'btn-xtra' || b.id === 'btn-mute' || b.id === 'btn-hud') return; setTimeout(() => { if (!$('#tr-more').classList.contains('hidden')) $('#btn-more').click(); }, 0); }, true); // 캡처 단계: 단추 쪽에서 전파를 막아도 닫히게
$('#btn-sw').onclick = () => { const el = $('#swpanel'); el.classList.toggle('hidden'); $('#btn-sw').classList.toggle('on', !el.classList.contains('hidden')); swRender(); };
$('#swpanel').addEventListener('click', (e) => { const b = e.target.closest('[data-sw]'); if (b) swPress(b.dataset.sw); if (e.target.closest('.sw-x')) $('#btn-sw').onclick(); });
$('#t3-more').onclick = () => { S.settings.tfull = !S.settings.tfull; document.body.classList.toggle('tfull', S.settings.tfull); $('#t3-more').textContent = S.settings.tfull ? '✕ 간단히' : '☰ 더보기'; save(); };
$('#t3-more').textContent = S.settings.tfull ? '✕ 간단히' : '☰ 더보기';
$('#t3-stamp').onclick = () => { audio.init(); show('stamps'); };
$('#t3-duo').onclick = () => startModeUI('duo', {});
$('#t3-bus').onclick = () => { audio.init(); openBusSetup(); };
$('#t3-free').onclick = () => startModeUI('free', {});
$('#t3-map').onclick = () => { audio.init(); show('mapedit'); };
$('#btn-god').onclick = () => openGod();
// 🚀 최고속도 판: 모든 차(내 차 · 버스)에 같은 최고속도 · 바로 적용
setMapTheme(S.settings && S.settings.mapTh);
if (S.settings && S.settings.busCluster && !S.settings.cluNew) { S.settings.cluOld = S.settings.busCluster; S.settings.busCluster = null; } if (S.settings) S.settings.cluNew = 1; // 새 액정 계기판이 기본 (전에 만든 건 '전에 쓰던 계기판'으로 되돌릴 수 있어요)
globalThis.__brakeMul = +(S.settings && S.settings.brakeMul) || 1; // 🛑 저장된 브레이크 세기
const VM_CH = [[0, '차마다 기본'], [40, '40'], [60, '60'], [80, '80'], [100, '100'], [120, '120'], [150, '150'], [200, '200'], [250, '250'], [300, '300']];
function vmaxPanelHtml(cls = '') {
  const v = +S.settings.vmaxAll || 0;
  return `<div class="vm-all ${cls}"><div class="vm-head"><b>🚀 모든 차 최고속도</b><span data-vmall-v>${v ? v + 'km/h' : '차마다 기본'}</span></div>
    <div class="vm-step"><button data-vmd="-10">−10</button><button data-vmd="-1">−1</button><b data-vmall-v>${v ? v + 'km/h' : '차마다 기본'}</b><button data-vmd="1">+1</button><button data-vmd="10">+10</button></div>
    <div class="vm-chips">${VM_CH.map(([k, n]) => `<button data-vmset="${k}" class="${v === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="vm-head" style="margin-top:8px"><b>🛑 브레이크 세기</b><span data-brk-v>${Math.round((+S.settings.brakeMul || 1) * 100)}%</span></div>
    <div class="vm-chips">${[[0.5, '약하게'], [0.75, '조금 약하게'], [1, '보통'], [1.5, '세게'], [2, '아주 세게'], [3, '최강']].map(([k, n]) => `<button data-brk="${k}" class="${(+S.settings.brakeMul || 1) === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="vm-head" style="margin-top:8px"><b>🛡️ 충돌방지 (자동 긴급 제동)</b><span>${S.settings.aeb === false ? '꺼짐' : '켜짐'}</span></div>
    <div class="vm-chips">${[[1, '켜기 (부딪히기 전에 알아서 멈춤)'], [0, '끄기']].map(([k, n]) => `<button data-aeb="${k}" class="${(S.settings.aeb === false ? 0 : 1) === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    ${G.P && G.P.spec.type !== 'bus' ? `<div class="vm-head" style="margin-top:8px"><b>🛞 긴급 조향 (부딪힐 것 같으면 핸들이 꺾여 피함)</b><span>${!hasOpt(G.P.own, 'esa') ? '옵션 없음' : S.settings.esa === false ? '꺼짐' : '켜짐'}</span></div>
    <div class="vm-chips">${hasOpt(G.P.own, 'esa') ? [[1, '켜기'], [0, '끄기']].map(([k, n]) => `<button data-esa="${k}" class="${(S.settings.esa === false ? 0 : 1) === k ? 'sel' : ''}">${n}</button>`).join('') : '<small>차고 → 옵션에서 「긴급 조향 보조」를 달면 쓸 수 있어요</small>'}</div>` : ''}
    <div class="vm-head" style="margin-top:8px"><b>⌨️ 키보드 속도 지킴 (W를 계속 눌러도 제한속도까지만)</b><span>6번 키 · −/+ 느리게 · 빠르게</span></div>
    <div class="vm-chips">${[['', '버스 운행 때만 (노선 · 고속 · 전세)'], ['1', '늘 켜기'], ['0', '끄기 (누르는 만큼 달림)']].map(([k, n]) => `<button data-kbk="${k}" class="${(S.settings.kbKeep && S.settings.kbKeep.on != null ? (S.settings.kbKeep.on ? '1' : '0') : '') === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <div class="vm-head" style="margin-top:8px"><b>⛰️ 땅 높낮이 (광주)</b><span>${S.settings.terrain === false ? '평평하게' : '실제처럼'}</span></div>
    <div class="vm-chips">${[[1, '실제처럼 (언덕 · 산)'], [0, '평평하게 (예전처럼)']].map(([k, n]) => `<button data-terr="${k}" class="${(S.settings.terrain === false ? 0 : 1) === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
    <small class="muted">지금 차: 최고 <b data-vmcur>${app.curVmax ? app.curVmax() : '-'}</b>km/h · 바꾸면 바로 적용돼요 (힘이 모자라면 그만큼 힘도 올려요)</small></div>`;
}
function bindVmax(root) {
  root.querySelectorAll('[data-aeb]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.settings.aeb = b.dataset.aeb === '1'; save(); toast(S.settings.aeb ? '🛡️ 충돌방지 켜짐' : '충돌방지 꺼짐 — 조심해서 운전하세요', 'info', 1800); root.querySelectorAll('[data-aeb]').forEach((x) => x.classList.toggle('sel', x === b)); });
  root.querySelectorAll('[data-kbk]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const K = kbKeep(); if (b.dataset.kbk === '') delete K.on; else K.on = b.dataset.kbk === '1'; save(); kbChip(); toast(b.dataset.kbk === '0' ? '⌨️ 속도 지킴 꺼짐 — W를 누르는 만큼 달려요' : `⌨️ 속도 지킴 ${b.dataset.kbk === '1' ? '늘 켜짐' : '버스 운행 때만'} — W를 계속 눌러도 제한속도까지만 (−/+ 로 느리게 · 빠르게, Shift+W 살살)`, 'info', 2600); root.querySelectorAll('[data-kbk]').forEach((x) => x.classList.toggle('sel', x === b)); });
  root.querySelectorAll('[data-esa]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.settings.esa = b.dataset.esa === '1'; save(); toast(S.settings.esa ? '🛞 긴급 조향 켜짐' : '긴급 조향 꺼짐', 'info', 1500); root.querySelectorAll('[data-esa]').forEach((x) => x.classList.toggle('sel', x === b)); });
  root.querySelectorAll('[data-terr]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const on = b.dataset.terr === '1'; if ((S.settings.terrain !== false) === on) return; S.settings.terrain = on; save(); toast(on ? '⛰️ 땅 높낮이를 실제처럼 — 게임을 다시 불러와요' : '땅을 평평하게 — 게임을 다시 불러와요', 'info', 2500); setTimeout(() => location.reload(), 900); });
  root.querySelectorAll('[data-brk]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.settings.brakeMul = +b.dataset.brk; globalThis.__brakeMul = S.settings.brakeMul; save(); root.querySelectorAll('[data-brk]').forEach((x) => x.classList.toggle('sel', x === b)); root.querySelectorAll('[data-brk-v]').forEach((x) => x.textContent = Math.round(S.settings.brakeMul * 100) + '%'); toast('🛑 브레이크 ' + b.textContent + ' (' + Math.round(S.settings.brakeMul * 100) + '%)', 'info', 1400); });
  root.querySelectorAll('[data-vmset]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); setVmaxAll(+b.dataset.vmset); root.querySelectorAll('[data-vmset]').forEach((x) => x.classList.toggle('sel', x === b)); const c = root.querySelector('[data-vmcur]'); if (c) c.textContent = app.curVmax(); });
  root.querySelectorAll('[data-vmd]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const cur = +S.settings.vmaxAll || app.curVmax() || 100; setVmaxAll(clamp(cur + +b.dataset.vmd, 20, 400)); root.querySelectorAll('[data-vmset]').forEach((x) => x.classList.toggle('sel', +x.dataset.vmset === S.settings.vmaxAll)); const c = root.querySelector('[data-vmcur]'); if (c) c.textContent = app.curVmax(); });
}
$('#btn-vmax').onclick = (e) => { e.stopPropagation(); const p = $('#vmaxpanel'); if (!p.classList.contains('hidden')) { p.classList.add('hidden'); return; } p.innerHTML = vmaxPanelHtml() + '<button class="vm-close">닫기</button>'; bindVmax(p); p.querySelector('.vm-close').onclick = () => p.classList.add('hidden'); p.classList.remove('hidden'); };
$('#t-god').onclick = () => openGod();
setInterval(() => { const a = isAdmin(); $('#btn-god').classList.toggle('hidden', !a); $('#t-god').classList.toggle('hidden', !a); }, 1000);
$('#t-mymap button').onclick = () => playMyMap(null);
// ===== 버스로 · 새 첫 화면 (t4): 예전 단추의 기능을 그대로 불러요 =====
{
  const clickSel = (sel) => { const b = document.querySelector(sel); if (b) b.click(); };
  const T4 = [
    ['#t4-bus', '#t3-bus'], ['#t4-free', '#t3-free'], ['#t4-co', '#t3-co'], ['#t4-build', '#s-title [data-go="busbuild"]'], ['#t4-map', '#t3-map'],
    ['#t4-daily', '#t-daily'], ['#t4-god', '#t-god'], ['#t4-snd', '#t-mute'], ['#t4-acct', '#t3-acct'], ['#t4-set', '#s-title [data-go="settings"]'],
  ];
  for (const [a, b] of T4) { const el = $(a); if (el) el.onclick = () => { audio.init(); clickSel(b); }; }
  // 더보기: 나머지 기능을 한 판에 (카드로)
  // 더보기: 자주 쓰는 8개만 크게, 나머지는 '그 밖의 것'을 눌러야 나와요 (예전엔 17개가 한꺼번에 나와 복잡했음)
  const MORE = [
    ['🏢', '내 버스회사', '버스 사고 노선 늘리기', '#t3-co', 1], ['🏭', '자동차 회사', '내 차 직접 만들어 팔기', '#t-carco', 1],
    ['🚌', '고속버스', '광주 → 서울 고속도로', '#t-xbus', 1], ['🛠️', '버스 만들기', '차체 · 계기판 · 실내', '#s-title [data-go="busbuild"]', 1], ['🚏', '노선 만들기', '지도에서 콕콕 눌러요', '#t-routenew', 1], ['🚗', '차 고르기', '내 차 바꾸기', '#t-pick', 1],
    ['🛒', '자동차 상점', '새 차 사기', '#s-title [data-go="shop"]', 1], ['🔧', '꾸미기 · 정비', '색 · 바퀴 · 튜닝', '#t-garage', 0],
    ['🎮', '다른 게임', '택시 · 구급차 · 소방 · 경찰', '#s-title [data-go="modes"]', 1], ['🗺️', '도시 고르기', '서울 · 대전 · 부산', '#s-title [data-go="map"]', 0],
    ['🗂️', '버스 관리자', '노선 · 배차', '#s-title [data-go="admin"]', 0], ['🧒', '쉬운 운전', '어린이용', '#t-easy', 0], ['👨‍👦', '둘이서 달리기', '화면 나눠 같이', '#t3-duo', 0],
    ['📮', '명소 도장', '명소 찾아가기', '#t3-stamp', 0], ['🏁', '퀘스트', '할 일', '#s-title [data-go="quest"]', 0], ['🏅', '업적', '모은 배지', '#t-ach', 0],
    ['🧑', '캐릭터', '내 모습', '#s-title [data-go="char"]', 0], ['🎤', '무대 시연', '자동 데모', '#t-stage', 0], ['⏻', '게임 끄기', '', '#s-title [data-go="exit"]', 0],
  ].filter((m) => document.querySelector(m[3]));
  $('#t4-more').onclick = () => {
    audio.init();
    const btn = ([i, n, d], k, big) => `<button data-more="${k}"><i>${i}</i><b>${n}</b>${big && d ? `<small>${d}</small>` : ''}</button>`;
    modal(`<h3 style="margin-bottom:4px">더보기</h3><div class="t4-moregrid main">${MORE.map((m, k) => m[4] ? btn(m, k, true) : '').join('')}</div>
      <button class="t5-restbtn" id="t5-rest">그 밖의 것 ▾</button><div class="t4-moregrid rest hidden" id="t5-restgrid">${MORE.map((m, k) => m[4] ? '' : btn(m, k, false)).join('')}</div>`, [{ label: '닫기' }]);
    setTimeout(() => {
      document.querySelectorAll('.t4-moregrid [data-more]').forEach((b) => b.onclick = () => { const sel = MORE[+b.dataset.more][3]; document.querySelector('.modal-btns button')?.click(); setTimeout(() => clickSel(sel), 60); });
      const r = document.querySelector('#t5-rest'); if (r) r.onclick = () => { const g = document.querySelector('#t5-restgrid'); g.classList.toggle('hidden'); r.textContent = g.classList.contains('hidden') ? '그 밖의 것 ▾' : '그 밖의 것 ▴'; };
    }, 30);
  };
  // ▶ 바로 출발: 지난번에 하던 것(버스 노선 · 자유 운전)을 한 번에, 처음이면 28번 버스
  const lastPlay = () => { try { const v = JSON.parse(localStorage.getItem('rk_last') || 'null'); return v && (v.id === 'realbus' || v.id === 'free') ? v : null; } catch (e) { return null; } };
  const goLabel = () => { const v = lastPlay(); const el = $('#t5-go-sub'); if (!el) return; el.textContent = !v ? '28번 버스 · 처음 운행' : v.id === 'free' ? '자유 운전 · 이어서 달리기' : `${(v.o && v.o.route) || ''}번 버스 · 이어서 운행`; };
  $$('#t5-quick [data-q]').forEach((b) => (b.onclick = () => { audio.init(); startModeUI(b.dataset.q, {}); })); // 바로 가기: 타임 트라이얼 · 길가 주차 · 면허 시험
  const go = $('#t5-go');
  if (go) go.onclick = () => {
    audio.init();
    const v = lastPlay() || { id: 'realbus', o: { route: '28' } };
    const o = v.id === 'realbus' ? { route: v.o.route || '28', dir: v.o.dir || 0, region: v.o.region || null, bus: 'company', fuel: S.settings.busFuel || 'auto' } : {};
    startModeUI(v.id, o);
  };
  goLabel(); setInterval(goLabel, 3000);
  const mtB = $('#t5-metro'); if (mtB) mtB.onclick = () => { audio.init(); startMode('metrodrive'); };
  const mpB = $('#t5-mp'); if (mpB) mpB.onclick = () => { audio.init(); clickSel('#t3-mp'); };
  // 모드 전환 · 이야기 카드는 메뉴 아래로
  const md = $('#t4-mode'); if (md) { const st = $('#t-story'), sw = $('#t-modesw'); if (st) md.appendChild(st); if (sw) md.appendChild(sw); }
  // 돈 · 도전 · 관리자 · 차 이름 따라 보이기
  setInterval(() => {
    const m = $('#t-money'), tm = $('#t4-money'); if (m && tm && tm.textContent !== m.textContent) tm.textContent = m.textContent.replace(/^₩\s*/, '');
    const d = $('#t-daily b'), dn = $('#t4-daily-n'); if (d && dn) dn.textContent = d.textContent;
    const g = $('#t4-god'); if (g) g.classList.toggle('hidden', !isAdmin());
    const snd = $('#t4-snd'), mu = $('#t-mute'); if (snd && mu) snd.classList.toggle('off', mu.classList.contains('off'));
  }, 500);
}
$('#t3-co').onclick = () => { audio.init(); if (app.ready === false) return toast('지도를 준비하는 중이에요…', 'info', 1500); show('career'); };
try { carcoSync(); } catch (e) { /* 무시 */ } // 🏭 내 자동차 회사 차를 상점 · 길 위 차 목록에
$('#t-xbus').onclick = () => { audio.init(); openBusSetup('xbus'); };
$('#t-routenew').onclick = () => { audio.init(); if (app.ready === false) return app.whenReady(() => { goLoad(false); openAdmin('editor'); }); openAdmin('editor'); };
$('#t3-admin').onclick = () => { audio.init(); if (app.ready === false) return app.whenReady(() => { goLoad(false); openAdmin('events'); }); openAdmin('events'); };
$('#t-easy').onclick = () => { S.settings.easy = !S.settings.easy; applyEasy(); save(); toast(S.settings.easy ? '🧒 쉬운 운전 모드 켜짐 — 최고 60km/h · 자동 긴급 제동 · 벌금·경찰 없음' : '쉬운 운전 모드 꺼짐', S.settings.easy ? 'good' : 'info', 3500); };
applyEasy();

// 운전석 계기판을 화면 해상도 그대로 선명하게: 3D 계기판 자리에 같은 그림(캔버스)을 겹쳐 그려요
const dashHi = document.createElement('div'); dashHi.id = 'dashHi'; document.body.appendChild(dashHi);
dashHi.addEventListener('click', (e) => { e.stopPropagation(); toggleClu(); }); // 계기판을 톡 누르면 바로 고르기
const huHi = document.createElement('div'); huHi.id = 'huHi'; huHi.className = 'hiOverlay'; document.body.appendChild(huHi);
// 3D 판(mesh)의 세 꼭짓점을 화면에 투영해서 DOM 캔버스를 그 자리에 딱 맞춰 붙여요 (항상 선명)
function placeOverlay(el, mesh, cv) {
  if (el.firstChild !== cv) el.replaceChildren(cv);
  mesh.updateWorldMatrix(true, false);
  const pts = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5]].map(([x, y], i) => _dc[i].set(x, y, 0).applyMatrix4(mesh.matrixWorld));
  if (pts.some((p) => _hp.copy(p).applyMatrix4(camera.matrixWorldInverse).z > -0.02)) { el.style.display = 'none'; return false; }
  for (const p of pts) p.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  const w = innerWidth, h = innerHeight;
  const sx = (p) => (p.x + 1) / 2 * w, sy = (p) => (1 - p.y) / 2 * h;
  const tl = [sx(pts[0]), sy(pts[0])], tr = [sx(pts[1]), sy(pts[1])], bl = [sx(pts[2]), sy(pts[2])];
  const LW = 1024, LH = cv.height / cv.width * 1024;
  cv.style.width = LW + 'px'; cv.style.height = LH + 'px';
  el.style.transform = `matrix(${(tr[0] - tl[0]) / LW},${(tr[1] - tl[1]) / LW},${(bl[0] - tl[0]) / LH},${(bl[1] - tl[1]) / LH},${tl[0]},${tl[1]})`;
  el.style.display = 'block';
  return true;
}
const _dc = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const MAXANI = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4);
function dashOverlay() {
  const P = G.P, o = P && P.obj;
  const drv = !!o && !P.onFoot && !G.photo && G.state === 'play' && CAMS[G.camMode][0] === 'driver';
  const huOk = drv && o.hu && o.huMesh;
  if (huOk) placeOverlay(huHi, o.huMesh, o.hu.canvas); else if (huHi.style.display !== 'none') huHi.style.display = 'none';
  // 계기판은 3D 그대로 — 대시보드 안에 박혀 있고 운전대 너머로 보여요.
  //  (예전엔 같은 그림을 화면 위에 겹쳐 그려서, 운전대 · 계기판 갓보다 앞에 '떠 있는' 것처럼 보였어요)
  const hi = drv && o.dashMesh && o.dash && S.settings.dashHi === true; // 겹쳐 그리기는 설정에서 켰을 때만
  if (o && o.dashMesh) {
    o.dashMesh.visible = hi ? !placeOverlay(dashHi, o.dashMesh, o.dash.tex.userData.canvas) : true;
    if (o.dashHood) o.dashHood.visible = P.spec.type === 'bus' || !drv; // 승용차는 계기판 갓이 바늘을 가려서 운전석 시점에선 숨김
    if (drv && o.dash) { const tx = o.dash.tex; if (tx.anisotropy !== MAXANI) { tx.anisotropy = MAXANI; tx.needsUpdate = true; } }
  }
  if (!hi && dashHi.style.display !== 'none') dashHi.style.display = 'none';
  window.__dashWhy = hi ? 'overlay' : drv ? '3d' : 'off';
  if (drv) G.dashLift = P.spec.type === 'bus' ? 0.03 : 0.04; // 앞 유리 너머 길이 주로 보이고, 계기판은 아래쪽에 살짝
}

// 엔진 연기 · 사진 모드
const smoke = new Smoke(scene);
const photo = new PhotoMode({ G, get env() { return env; }, get S() { return S; }, canvas: renderer.domElement, audio, save: () => saveSoon(), canOpen: () => G.state === 'play' && G.P && !G.P.onFoot });
// 🎤 무대 시연 모드
let stage = null;
function makeStage() {
  if (stage) return stage;
  stage = new Stage({ G, S, audio, autod, roadInfoAt, startMode: (m, o) => startMode(m, o), setMirrors: (v) => { G.mirrorsOn = v; }, setBis: (v) => { if (v && !bis.on && G.mission && G.mission.gap) toggleBis(); else if (!v && bis.on) { bis.toggle(false); $('#btn-bis').classList.remove('on'); } }, setPlayer: (o) => setPlayer(o), toMenu: () => toMenu(), get env() { return env; }, tr: (t) => (globalThis.HP_I18N && HP_I18N.lang === 'en' ? HP_I18N.tr(t) : t), STORE: true });
  return stage;
}
const police = new Police({
  scene, audio, toast, hint, groundY, quest: (id, n) => quest(id, n),
  get P() { return G.P; },
  say: (t) => { if (S.settings.voice !== false) audio.speak(t, true); },
  pay: (n, why) => { S.money = Math.max(0, S.money - n); toast(`<b>-${won(n)}</b> ${why}`, 'bad'); saveSoon(); },
  allowed: () => !G.demo && !S.settings.easy && !ctx.sirenOn && G.state === 'play' && G.P && G.P.spec.type !== 'bus' && !(G.mission instanceof LicenseMission) && !(G.mission instanceof CheckpointMission) && !(G.mission instanceof ParkingMission),
});
$('#p-photo').onclick = () => { resume(); setTimeout(() => photo.open(), 50); };

// 마우스로 둘러보기 / 확대
const cv = renderer.domElement;
let drag = null;
let tap = null; // 톡 누르기 (끌지 않고 떼기)
cv.addEventListener('pointerdown', (e) => { tap = { x: e.clientX, y: e.clientY, t: performance.now() }; drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
  if (CAMS[G.camMode][0] === 'free' && !G.P.onFoot) { G.free.yaw -= dx * 0.004; G.free.pitch = clamp(G.free.pitch - dy * 0.004, -1.4, 1.4); }
  else { G.lookYaw -= dx * 0.005; G.lookPitch = clamp(G.lookPitch - dy * 0.004, -0.9, 0.7); }
  G.lastLook = performance.now();
});
cv.addEventListener('pointerup', (e) => {
  drag = null; const t = tap; tap = null;
  if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 9 || performance.now() - t.t > 450) return;
  if (G.bigMap) { toggleBigMap(false); return; }
  if (pickOpen()) { closePick(); return; }
  if (!busTab() || G.state !== 'play') return;
  const tb = G.P.obj.tablet; let q = view.rect(tb.mesh, camera, 0); if (q && tb.split && tb.navMesh) { const n = view.rect(tb.navMesh, camera, 0); if (n) { const x0 = Math.min(q[0], n[0]), y0 = Math.min(q[1], n[1]); q = [x0, y0, Math.max(q[0] + q[2], n[0] + n[2]) - x0, Math.max(q[1] + q[3], n[1] + n[3]) - y0]; } }
  if (!q || t.x < q[0] || t.x > q[0] + q[2] || t.y < q[1] || t.y > q[1] + q[3]) return;
  const nq = tb.split && tb.navMesh ? view.rect(tb.navMesh, camera, 0) : null;
  if (busNavOn() && (nq ? t.x > nq[0] && t.x < nq[0] + nq[2] && t.y > nq[1] && t.y < nq[1] + nq[3] : tb.lay.full || (t.x - q[0]) / q[2] < 0.585)) toggleBigMap(true); else choose('tablet'); // 태블릿의 지도를 누르면 큰 지도 · 다른 칸을 누르면 화면 고르기
});
cv.addEventListener('wheel', (e) => { G.zoom = clamp(G.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.45, 3); }, { passive: true });

// ===================== 운전석 버튼 · 기어 · 페달 · 핸들 =====================
const ACT = { more: 'more', garage: 'garage', key: 'KeyI', park: 'KeyB', lights: 'KeyL', wiper: 'KeyK', cabin: 'KeyJ', door0: 'Digit1', door1: 'Digit2', blinkL: 'KeyZ', hazard: 'KeyV', blinkR: 'KeyX', mirror: 'KeyM', cam: 'KeyC', scc: 'KeyO', auto: 'KeyU', sccup: 'Equal', sccdn: 'Minus', ret: 'KeyQ' };
document.querySelectorAll('#ctrlbar [data-act], #blinkpad [data-act]').forEach((b) => {
  const a = b.dataset.act;
  if (a === 'horn') {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.state === 'play') audio.horn(true, G.P.spec.type === 'bus'); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => audio.horn(false));
  } else if (a === 'more') b.addEventListener('click', () => document.querySelector('#ctrlbar .more').classList.toggle('hidden'));
  else if (a === 'garage') b.addEventListener('click', () => openCfg());
  else if (a === 'tabpick') b.addEventListener('click', () => choose('tablet')); else if (a === 'adpick') b.addEventListener('click', () => choose('auto'));
  else b.addEventListener('click', () => { if (G.state === 'play') action(ACT[a]); });
});
document.querySelectorAll('#gearsel [data-g]').forEach((b) => b.addEventListener('click', () => { if (G.state === 'play') setGear(b.dataset.g); }));
// 수동 변속 (뉴 슈퍼 에어로시티 고상급): R 윗단 · F 아랫단 / 화면 ▲▼
function mShift(d, direct, noClutch) {
  const P = G.P; if (!P || !P.sim.manual || P.onFoot) return;
  // 클러치를 밟아야 기어가 들어가요 (안 밟으면 "끼긱") — 컨트롤러의 패들 · 클러치 페달 없는 기어봉은 알아서 끊어 줘요
  if (!autod.on && !noClutch && (G.clutch || 0) < 0.6) { audio.burst(0.35, 2400, 'bandpass', 0.18, 6); toast('🦶 클러치(왼쪽 페달 · 키보드 왼쪽 Shift)를 끝까지 밟고 기어를 바꿔요', 'warn', 2000); return; }
  const r = P.sim.shift(d, direct);
  if (r === 'ok') { audio.thunk(0, 0.25); audio.tone(180, 0.05, 'square', 0.04); }
  else if (r === 'grind') { audio.burst && audio.burst(0.35, 2400, 'bandpass', 0.18, 6); toast(P.sim.mg >= 0 && d < 0 && P.sim.vl * 3.6 > 3 && P.sim.mg === 0 ? '⚠️ 앞으로 가는 중엔 R(후진)이 안 들어가요 — 먼저 멈춰요' : '⚠️ 끼긱! 속도에 비해 너무 낮은 단이에요', 'warn', 1500); }
  mShiftUI();
}
function mShiftUI() {
  const P = G.P, el = $('#mshift'); if (!el) return;
  const on = !!(P && P.sim.manual && !P.onFoot);
  el.classList.toggle('hidden', !on); document.body.classList.toggle('manual', on);
  if (on) { const g = String(P.sim.mg === -1 ? 'R' : P.sim.mg === 0 ? 'N' : P.sim.mg); el.querySelector('.hg').classList.toggle('g6', P.sim.manual >= 6); el.querySelectorAll('[data-hg]').forEach((b) => b.classList.toggle('sel', b.dataset.hg === g)); }
}
$('#mshift').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-hg]'); if (b) { e.preventDefault(); const g = b.dataset.hg; mShift(0, g === 'R' ? -1 : g === 'N' ? 0 : +g); } });
// 🔑 시동 버튼: 브레이크를 밟은 채로 눌러야 걸려요 · 걸리면 계기판 바늘이 끝까지 한 번 올라갔다 내려와요
// 버스는 공기압이 찰 때까지 몇 초 기다려야 출발 (AIR 경고등)
function retUI() {
  const P = G.P, el = $('#retlever'); if (!el) return;
  const on = !!(P && !P.onFoot && P.spec.type === 'bus' && !P.spec.ev);
  el.classList.toggle('hidden', !on);
  if (on) { el.querySelector('b').textContent = P.retarder ? String(P.retarder) : 'OFF'; el.classList.toggle('on', !!P.retarder); }
}
$('#retlever').addEventListener('pointerdown', (e) => { e.preventDefault(); const P = G.P; if (!P) return; P.retarder = ((P.retarder || 0) + 1) % 5; audio.tone(900, 0.03, 'square', 0.03); retUI(); });
function engineButton() {
  const P = G.P; if (!P || P.onFoot) return;
  audio.init();
  if (!P.engine && P.preOk === false) return toast('🧾 운행 전 점검을 먼저 끝내요', 'warn', 1800);
  if (P.engine) {
    if (P.sim.kmh > 5) return toast('달리는 중엔 시동을 끌 수 없어요', 'warn', 1400);
    P.engine = false; audio.tone(60, 0.4, 'sine', 0.06); toast('🔑 시동 꺼짐', 'info', 1200); return;
  }
  const brk = key('KeyS', 'ArrowDown') || (G.brkIn || 0) > 0.2 || P.park || (P.sim.manual && (P.sim.mg === 0 || (G.clutch || 0) > 0.6));
  if (!brk) return toast('🦶 브레이크(S)를 밟은 채로 시동 버튼(I)을 눌러 주세요', 'warn', 2200);
  if (P.sim.manual && P.sim.mg !== 0 && (G.clutch || 0) < 0.6) return toast('⚙️ 기어가 들어가 있어요 — 클러치를 밟거나 N(중립)에서 시동을 걸어요', 'warn', 2200);
  P.engine = true; G.sweepT = 1.6;
  if (P.spec.ev) { audio.tone(523, 0.15, 'sine', 0.1); audio.tone(784, 0.3, 'sine', 0.1, 0.15); toast('⚡ READY — 전기차 준비 완료', 'good', 1500); }
  else {
    // 스타터 "그르르릉" → 엔진 "부릉"
    for (let k = 0; k < 6; k++) audio.burst(0.07, 160 + k * 8, 'lowpass', 0.35, 2, k * 0.09);
    setTimeout(() => { audio.burst(0.6, 300, 'lowpass', 0.5); audio.tone(90, 0.5, 'sawtooth', 0.08); }, 560);
    toast('🔑 시동 켜짐', 'info', 1200);
  }
  if (P.spec.type === 'bus' && !P.spec.ev) { G.airT = 7; G.airReset = true; setTimeout(() => toast('💨 공기압 충전 중… 빨간 AIR 경고등이 꺼지면 출발할 수 있어요', 'info', 3000), 700); }
  else if (P.spec.type === 'bus') { G.airT = 3; G.airReset = true; }
}
function setGear(g) {
  const P = G.P;
  if ((g === 'R' && P.sim.vl > 1) || (g === 'D' && P.sim.vl < -1) || (g === 'P' && P.sim.kmh > 3)) return toast('먼저 차를 멈추고 기어를 바꿔요', 'warn', 1500);
  P.gearMode = g;
  toast(g === 'auto' ? '⚙️ 자동 기어 (S를 계속 누르면 후진)' : `⚙️ 기어 ${g} ${{ P: '주차', R: '후진', N: '중립', D: '주행' }[g]}`, 'info', 1200);
}
const showPads = S.settings.pads !== false || isTouch;
document.body.classList.toggle('pads', showPads);
if (showPads) {
  $('#pedals').classList.remove('hidden'); $('#wheelpad').classList.remove('hidden'); $('#blinkpad').classList.remove('hidden');
  document.querySelectorAll('#pedals [data-k]').forEach((b) => {
    const k = b.dataset.k;
    // 슬라이드 페달: 누른 채 손가락을 위로 밀수록 세게 (아래쪽 25% ~ 맨 위 100%)
    G.pedalAmt = G.pedalAmt || {};
    const amt = (e) => { const r = b.getBoundingClientRect(); const a = clamp(0.25 + 0.75 * (1 - (e.clientY - r.top) / Math.max(1, r.height)), 0.25, 1); G.pedalAmt[k] = a; b.style.setProperty('--amt', Math.round(a * 100) + '%'); };
    const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } G.touch[k] = true; amt(e); b.classList.add('press'); };
    const off = () => { G.touch[k] = false; G.pedalAmt[k] = 1; b.classList.remove('press'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointermove', (e) => { if (G.touch[k]) amt(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, off);
  });
  const wp = $('#wheelpad');
  let wd = null;
  const ang = (e) => { const r = wp.getBoundingClientRect(); return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))); };
  // 실제 핸들처럼 돌린 각도를 계속 더해요 (반 바퀴 넘게 돌리면 반대로 튀던 버그 수정)
  // 끝에서 끝까지 3바퀴 (한쪽 1.5바퀴 = 540°)
  const LOCK = Math.PI * 3;
  // 📯 핸들 가운데 = 경적. 가운데에서 시작한 손가락은 경적만, 테두리에서 시작한 손가락은 조향만 해요 (돌리다가 가운데를 스쳐도 안 울림 · 두 손가락 따로)
  let hp = null, hOff = 0;
  const hubR = (e) => { const r = wp.getBoundingClientRect(); return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / (r.width / 2); };
  const hornOff = () => { if (!hp) return; const w = Math.max(0, 180 - (performance.now() - hp.t)); hp = null; clearTimeout(hOff); hOff = setTimeout(() => { audio.horn(false); wp.classList.remove('honk'); }, w); };
  wp.addEventListener('pointerdown', (e) => {
    e.preventDefault(); wp.setPointerCapture(e.pointerId);
    if (hubR(e) < 0.36) { if (!hp && G.state === 'play') { clearTimeout(hOff); hp = { id: e.pointerId, t: performance.now() }; audio.horn(true, G.P.spec.type === 'bus'); wp.classList.add('honk'); } return; }
    if (wd) return;
    wd = { id: e.pointerId, last: ang(e), acc: 0, s0: G.wheelSteer || 0 }; G.wheelHeld = true;
  });
  wp.addEventListener('pointermove', (e) => {
    if (hp && e.pointerId === hp.id) { if (hubR(e) > 0.55) hornOff(); return; }
    if (!wd || e.pointerId !== wd.id) return;
    const a = ang(e); if (hubR(e) < 0.2) { wd.last = a; return; } // 한가운데를 지나갈 땐 각도가 튀니까 안 셈
    let d = a - wd.last; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    wd.last = a; wd.acc += d;
    const v = wd.s0 - wd.acc / LOCK;
    if (v > 1) wd.acc = (wd.s0 - 1) * LOCK; if (v < -1) wd.acc = (wd.s0 + 1) * LOCK; // 끝까지 돌리면 더 안 돌아가요
    G.wheelSteer = clamp(v, -1, 1);
  });
  const rel = (e) => { if (hp && e.pointerId === hp.id) return hornOff(); if (wd && e.pointerId === wd.id) { wd = null; G.wheelHeld = false; } };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) wp.addEventListener(ev, rel);
}

// ===================== 작은 화면 (휴대폰 가로 · 미리보기 창) =====================
// 화면이 작으면 HUD 전체를 비율대로 줄이고, 위쪽 버튼은 아이콘만 보여 줘요
const HUD_SHORT = { 'btn-nav': '🧭', 'btn-scc': '⟳', 'btn-auto': '🤖' };
function fitHud() {
  const k = Math.min(innerWidth / 1180, innerHeight / 700);
  const z = Math.max(0.5, Math.min(1, k * 1.08));
  const compact = z < 0.96;
  document.body.classList.toggle('compact', compact);
  document.body.classList.toggle('tiny', z < 0.72);
  document.documentElement.style.setProperty('--hz', compact ? z.toFixed(3) : '1');
  // 터치 조작(핸들 · 페달 · 버튼)은 덜 줄여서 손가락으로 누르기 쉽게
  document.documentElement.style.setProperty('--tz', compact ? (Math.min(1, z * 1.4) / z).toFixed(3) : '1');
  document.documentElement.style.setProperty('--uz', compact ? (1 / z).toFixed(3) : '1');
  for (const id in HUD_SHORT) {
    const b = document.getElementById(id); if (!b) continue;
    if (true) { if (!b.dataset.full) b.dataset.full = b.textContent; b.textContent = HUD_SHORT[id]; b.dataset.noi18n = ''; }
    else if (b.dataset.full) { b.textContent = b.dataset.full; delete b.dataset.full; }
  }
}
addEventListener('resize', fitHud); fitHud();

// ===================== 상호작용 (E) =====================
function interact() {
  const P = G.P;
  if (P.onFoot) {
    if (G.shop) return shopInteract();
    if (transit && transit.interact(P.px, P.pz)) return;
    const hub = hubNear(P.px, P.pz);
    if (hub) return openTickets(hub);
    const d = Math.hypot(P.px - P.sim.x, P.pz - P.sim.z);
    { const hm = homeSpot(); if (hm && Math.hypot(P.px - hm.x, P.pz - hm.z) < 4) return enterShop(hm); }
    { const sh = W.shopNear && W.shopNear(P.px, P.pz); if (sh && (d > P.len / 2 + 3 || Math.hypot(P.px - sh.x, P.pz - sh.z) < 1.6)) return enterShop(sh); }
    if (d < P.len / 2 + 3) exitFoot(false);
    else if (d > 60) callCar();
    else toast('차 가까이 가서 E를 누르면 탈 수 있어요', 'info');
    return;
  }
  if (P.sim.kmh > 2) return toast('먼저 차를 멈춰 주세요', 'warn', 1200);
  const own = P.own;
  if (own.fuel <= 0.5 && !fuelZone()) {
    const zs = W.zones.filter((z) => z.type === (P.spec.ev ? 'ev' : 'fuel'));
    const z = zs.sort((a, b) => Math.hypot((a.x0 + a.x1) / 2 - P.sim.x, (a.z0 + a.z1) / 2 - P.sim.z) - Math.hypot((b.x0 + b.x1) / 2 - P.sim.x, (b.z0 + b.z1) / 2 - P.sim.z))[0];
    S.money = Math.max(0, S.money - 200000); own.fuel = 40;
    placePlayer((z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2, P.sim.heading);
    return toast('🚨 긴급출동! 가까운 충전·주유소로 옮겼어요 (-20만원)', 'bad');
  }
  const fz = fuelZone();
  if (fz && (own.fuel < 99 || (own.dirt || 0) >= 3 || (own.dmg || 0) >= 1)) {
    const cost = Math.round((100 - own.fuel) * (P.spec.type === 'bus' ? 1500 : 800) * (P.spec.ev ? 0.45 : 1));
    G.state = 'pause'; audio.engine({ on: false });
    serviceMenu({ P, S, fuelCost: cost, refuel: () => { G.refuel = { t: 0 }; toast(`${P.spec.h2 ? '💧 수소 충전' : P.spec.ev ? '⚡ 충전' : '⛽ 주유'} 시작 (-${won(cost)})`, 'money'); }, toast, audio, save: saveSoon, quest })
      .then(() => { if (G.state === 'pause' && $('#modal').classList.contains('hidden')) G.state = 'play'; });
    return;
  }
  const hub = hubNear(P.sim.x, P.sim.z, 90);
  enterFoot();
  if (hub) openTickets(hub);
}
// ===================== 기차역 · 공항: 표 사고 다른 도시로 =====================
function laneNear(x, z, R = 160) {
  let best = null;
  const n = Math.ceil(R / 60); const seen = new Set();
  for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) for (const e of edgesNear(x + dx * 60, z + dz * 60)) {
    if (seen.has(e)) continue; seen.add(e);
    if (e.elevated || e.ramp || e.corr || e.kind === 'highway' || e.kind === 'ic') continue;
    const s = clamp((x - e.a.x) * e.dir.x + (z - e.a.z) * e.dir.z, 0, e.len);
    const d = Math.hypot(e.a.x + e.dir.x * s - x, e.a.z + e.dir.z * s - z);
    if (!best || d < best.d) best = { e, s, d };
  }
  if (!best || best.d > R) return null;
  const Ls = W.links.filter((L) => L.edge === best.e);
  const sOf = (L) => clamp(L.from === best.e.a ? best.s : L.len - best.s, L.s0 + 2, Math.max(L.s0 + 2, L.s1 - 2));
  const L = Ls.sort((a, b) => { const qa = lanePos(a, a.n - 1, sOf(a)), qb = lanePos(b, b.n - 1, sOf(b)); return Math.hypot(qa.x - x, qa.z - z) - Math.hypot(qb.x - x, qb.z - z); })[0];
  if (!L) return null;
  const q = lanePos(L, L.n - 1, sOf(L));
  return { x: q.x, z: q.z, heading: L.heading, link: L, s: sOf(L) };
}
const hsrAt = (hub) => { const o = []; for (const L of hsrLines()) { const i = L.st.findIndex((q) => q.hub === hub); if (i >= 0) o.push({ L, i }); } return o; }; // 이 기차역에 서는 KTX · SRT 노선
function hubCurb(h) { if (!h.curb) h.curb = laneNear(h.x, h.z, 160) || laneNear(h.x, h.z, 650); return h.curb; }
function openTickets(hub) {
  const P = G.P;
  if (G.mission && G.mission.riders) return toast('버스 운행 중에는 기차 · 비행기를 탈 수 없어요', 'warn');
  const trips = tripsFrom(hub);
  const icon = (k) => (k === 'air' ? '✈️' : k === 'metro' ? '🚇' : k === 'xbus' ? '🚌' : '🚄');
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card wide tix"><h3>${icon(hub.kind)} ${hub.name} <small class="muted">${hub.kind === 'air' ? '항공권' : '승차권'} · 가진 돈 ${won(S.money)}</small></h3>
    <p class="muted">내 차는 도착지 ${hub.kind === 'air' ? '공항' : '역'} 앞으로 옮겨 드려요 (탁송). 도착하면 걸어서 내려요.</p>
    ${hsrAt(hub).length ? `<div class="tix-list" style="margin-bottom:8px">${hsrAt(hub).map((q, k) => `<button class="tix-row ktx" data-h="${k}"><span class="tx-svc">🚄 ${q.L.svc}</span><b>${q.L.name.replace(/^(KTX|SRT) /, '')} 타는 곳으로</b><small>역 안으로 걸어 들어가 열차를 직접 타요 (갈아타기 · 길 안내)</small><span class="tx-time">3D</span><span class="tx-fare">내릴 때 계산</span></button>`).join('')}</div>` : ''}
    <div class="tix-list">${trips.map((t, i) => `<button class="tix-row ${t.svc === 'SRT' ? 'srt' : t.svc === 'KTX' ? 'ktx' : t.kind}" data-i="${i}"><span class="tx-svc">${icon(t.kind)} ${t.svc}</span><b>${t.to.name}</b><small>${t.to.city}</small><span class="tx-time">${Math.floor(t.min / 60) ? Math.floor(t.min / 60) + '시간 ' : ''}${t.min % 60}분</span><span class="tx-fare">${t.fare.toLocaleString()}원</span></button>`).join('') || '<p>여기서 갈 수 있는 곳이 없어요</p>'}</div>
    <div class="modal-btns"><button data-x="0">닫기</button></div></div>`;
  m.classList.remove('hidden');
  $('[data-x="0"]', m).onclick = () => m.classList.add('hidden');
  m.querySelectorAll('.tix-row').forEach((b) => b.onclick = () => { m.classList.add('hidden'); if (b.dataset.h !== undefined) { const q = hsrAt(hub)[+b.dataset.h]; openMetro('walk', q.L, q.i); } else doTrip(hub, trips[+b.dataset.i]); });
}
async function doTrip(hub, trip) {
  const P = G.P;
  if (S.money < trip.fare) return toast('돈이 부족해요', 'bad');
  S.money -= trip.fare; refreshMoneyHud();
  const prev = G.state; G.state = 'trip';
  $('#hud').classList.add('hidden');
  audio.engine({ on: false });
  try { if (nav) nav.stop(true); } catch (e) { /* 무시 */ }
  const dest = trip.to;
  await playTrip(trip, hub, async () => { if (dest.reg) await W.ensureRegion(dest.reg); });
  if (env) env.hour = (env.hour + trip.min / 60) % 24;
  const q = hubCurb(dest) || { x: dest.x, z: dest.z, heading: 0 };
  if (P.onFoot) exitFoot(true);
  placePlayer(q.x, q.z, q.heading);
  if (dest.kind === 'air') decorateAirport(scene, dest);
  G.state = prev === 'trip' ? 'play' : 'play';
  $('#hud').classList.remove('hidden');
  enterFoot();
  toast(`${trip.kind === 'air' ? '✈️' : trip.kind === 'xbus' ? '🚌' : '🚄'} <b>${dest.name}</b> 도착! 내 차는 바로 옆에 세워 뒀어요 (E: 타기)`, 'good', 4000);
  save();
}
const adminInf = () => isAdmin() && !(S.gm && S.gm.unlimited === false) && (!storyOn() || !(S.gm && S.gm.storyInf === false)); // 👑 관리자 무제한 머니
function moneyTxt() { return adminInf() ? '♾️ 무제한' : won(S.money); }
function refreshMoneyHud() { const el = $('#money'); if (el) el.textContent = moneyTxt(); }
// ---- ⌨️ 키보드 운전 (PC): 속도 지킴 · 살살 밟기 ----
// 키보드는 '밟거나 떼거나' 뿐이라 천천히 가기가 어려워요.
//   속도 지킴: W를 계속 눌러도 그 길의 제한속도(−/+ 로 '제한속도보다 5 느리게 · 빠르게')까지만 가고 그 속도를 지켜요.  6: 켜기/끄기 · Y: 제한속도 그대로
//             (한 번도 안 정했으면 손님을 태우는 버스 운행 때만 켜져 있어요 — 6번으로 한 번 정하면 그 뒤로는 정한 대로)
//   살살 밟기: Shift 를 누른 채 W · S 를 밟으면 조금만 밟아요.  버스는 W만 눌러도 출발을 부드럽게 (누르고 있으면 점점 깊이)
//   터치 페달 · 게임패드 · 레이싱 휠은 밟는 깊이를 조절할 수 있으니 그대로예요.
const kbKeep = () => S.settings.kbKeep || (S.settings.kbKeep = { ofs: 0 });
const kbKeepOn = () => { const K = S.settings.kbKeep, P = G.P, m = G.mission; return K && K.on != null ? !!K.on : !!(P && P.spec.type === 'bus' && m && (m.route || m instanceof CharterMission || m instanceof ExpressMission || m instanceof HighwayBusMission)); }; // 손님을 태우는 버스 운행 (노선 · 전세 · 시외 · 고속)
// 지킬 속도 = 그 길의 제한속도 + 내가 정한 차이 (−/+ 로 5씩: '제한속도보다 10 느리게'처럼 — 길이 바뀌어도 그대로 따라가요)
function kbKeepTarget() { return clamp((G.kbL ? G.kbL.v : (G.road && G.road.limit) || 30) + (+kbKeep().ofs || 0), 10, 160); }
// 지금 길의 제한속도 (교차로를 지날 때 옆길 표지가 잠깐 잡혀도 브레이크를 밟지 않게: 낮아질 땐 0.7초, 높아질 땐 0.3초 이어져야 바꿔요)
function kbLimit(dt) {
  const lim = (G.road && G.road.limit) || 30, q = G.kbL || (G.kbL = { v: lim, c: lim, t: 0 });
  if (lim === q.v) { q.c = lim; q.t = 0; } else { if (lim !== q.c) { q.c = lim; q.t = 0; } q.t += dt; if (q.t > (lim < q.v ? 0.7 : 0.3)) { q.v = lim; q.t = 0; } }
  return q.v;
}
const kbOfsTxt = (o) => (o ? `제한속도보다 ${Math.abs(o)} ${o < 0 ? '느리게' : '빠르게'}` : '제한속도 그대로');
function kbKeepToast() {
  const o = +kbKeep().ofs || 0, on = kbKeepOn();
  toast(on ? `⌨️ 속도 지킴 <b>${Math.round(kbKeepTarget())}km/h</b> (${kbOfsTxt(o)}) — W를 계속 눌러도 여기까지만 가요${o > 10 ? ' · 10 넘게 빠르면 과속이에요' : ''} · −/+: 느리게 · 빠르게${o ? ' · Y: 제한속도 그대로' : ''} · 6: 끄기` : '⌨️ 속도 지킴 꺼짐 — W를 누르는 만큼 달려요 (6: 다시 켜기 · Shift+W: 살살 밟기)', 'info', on ? 3400 : 2400);
  G.kbTold = true; kbChip(); saveSoon();
}
function kbKeepToggle() { const P = G.P; if (!P || P.onFoot) return; kbKeep().on = !kbKeepOn(); G.kbUsed = true; kbKeepToast(); }
function kbKeepAdjust(d) { const P = G.P; if (!P || P.onFoot) return; const K = kbKeep(); K.ofs = clamp((+K.ofs || 0) + d, -50, 60); K.on = true; G.kbUsed = true; kbKeepToast(); }
function kbKeepAuto() { const P = G.P; if (!P || P.onFoot) return; const K = kbKeep(); K.ofs = 0; K.on = true; G.kbUsed = true; kbKeepToast(); }
function kbChip() {
  const el = $('#kbchip'); if (!el) return;
  const on = !!(G.kbUsed && G.P && !G.P.onFoot && !autod.on && kbKeepOn()), o = +kbKeep().ofs || 0;
  const html = on ? `⌨️ 속도 지킴 <button data-kb="-" title="더 느리게 (− 키)">−</button><b>${Math.round(kbKeepTarget())}</b>km/h<button data-kb="+" title="더 빠르게 (+ 키)">＋</button><em>${o ? '제한속도' + (o > 0 ? '+' : '−') + Math.abs(o) : '제한속도'}</em><button data-kb="x" title="끄기 (6번 키)">6: 끄기</button>` : '';
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; el.classList.toggle('hidden', !on); }
}
// 마우스 · 손가락으로도: − ＋ 끄기
$('#kbchip').addEventListener('click', (e) => { const b = e.target.closest('[data-kb]'); if (!b || G.state !== 'play') return; e.stopPropagation(); b.blur(); if (b.dataset.kb === 'x') kbKeepToggle(); else kbKeepAdjust(b.dataset.kb === '-' ? -5 : 5); });
// ---- 운전 보조 켜고 끄기 ----
function toggleAssist(mode) {
  const P = G.P;
  if (!P || P.onFoot) return;
  if (autod.mode === mode) { autod.off(); toast(mode === 2 ? '🛑 자율주행 꺼짐 — 직접 운전하세요' : 'SCC 꺼짐', 'info', 1500); return; }
  if (!P.engine) return toast('먼저 시동을 걸어 주세요 (I)', 'warn');
  if (P.park) P.park = false;
  if (P.gearMode !== 'auto' && P.gearMode !== 'D') P.gearMode = 'auto';
  const r0 = roadInfoAt(P.sim.x, P.sim.z, P.sim.level === 'hwy' ? 'hwy' : 'surface'), road = r0 && r0.link ? r0 : null;
  if (mode === 2 && !hasOpt(P.own, 'hda2')) return toast("🤖 자율주행은 '고속도로 주행 보조 2' 옵션이 있어야 해요 — 차고 → 옵션에서 달 수 있어요 (스마트 크루즈 O는 그냥 돼요)", 'warn', 4000);
  // 차고지 마당: 출입구로 나가서 찻길에 올라타요
  const yz = mode === 2 && !road && P.sim.level === 'surface' ? (W.zones || []).find((z) => z.yard && z.has && z.has(P.sim.x, P.sim.z, 4)) : null;
  const near = mode === 2 && !road && !yz ? AutoDrive.nearRoad(P.sim) : null;
  if (mode === 2 && !road && !yz && !near) return toast('도로나 차고지 안에서 자율주행을 켤 수 있어요', 'warn');
  autod.engage(mode, P.sim, road || near);
  if (yz) { autod.startYard(yz.yard, true, P.sim); toast(`🅿️ ${yz.name}에서 나갈게요 — 찻길 차를 보내고 들어가요`, 'good', 3000); audio.beep(); return; }
  if (mode === 2 && !(mp3 && mp3.playing)) setTimeout(() => toast('🎵 자율주행 중엔 위쪽 🎵 버튼으로 노래를 들어 보세요', 'info', 3500), 5000);
  if (mode === 2) toast(`🤖 자율주행 시작! ${nav.active ? '내비 경로를 따라가요' : '길을 따라가요 (내비 목적지를 정하면 거기까지 가요)'} · 제한속도 자동 · 깜빡이(Z/X)로 차로 변경 · 느린 차는 알아서 추월 · 브레이크(S)나 U로 끄기`, 'good', 4500);
  else toast(`🚗 스마트 크루즈 켜짐 · ${autod.set}km/h${autod.autoSpd ? ' (제한속도 자동)' : ''} · +/-: 속도 · Y: 제한속도 자동 · T: 차간거리 · S: 끄기${autod.onHwy ? '' : ' · 고속도로에선 구간 속도를 자동 유지'}`, 'good', 3500);
  audio.beep();
}
// 자율주행 · SCC 패널의 속도 버튼
$('#adas').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-ad]'); if (!b || !autod.on) return;
  e.preventDefault(); e.stopPropagation();
  if (b.dataset.ad === 'set') { choose('auto'); return; }
  if (b.dataset.ad === 'up') autod.adjust(5);
  else if (b.dataset.ad === 'dn') autod.adjust(-5);
  else { const on = autod.toggleAuto(G.road && G.road.limit); toast(on ? '🚦 제한속도를 따라가요' : '내가 정한 속도로 달려요 — ＋/− 로 맞춰요', 'info', 1600); return; }
  assistToast();
});
function assistToast() { toast(`${autod.manual ? '🤖 자율주행 내 속도' : '설정 속도'} <b>${autod.set}km/h</b>${autod.manual ? ' (제한속도와 상관없이 · 커브·신호·앞차에선 알아서 줄여요)' : ''} · 차간거리 ${'▮'.repeat(autod.gapI + 1)}${'▯'.repeat(3 - autod.gapI)}`, 'info', 1200); }
function updateAssistHud() {
  const el = $('#adas');
  if (!autod.on || G.P.onFoot) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const r = G.road && G.road.edge ? G.road : null, hw = !!(r && (r.kind === 'highway' || r.edge.elevated));
  const lim = autod.manual || autod.mode === 2 ? Math.round(autod.set) : hw && autod.hda ? Math.min(autod.set, r.limit) : autod.set;
  const tags = `${hw && !autod.manual ? '<em class="hda">HDA</em>' : ''}${autod.autoSpd ? '<em>AUTO</em>' : autod.manual ? '<em class="me">내 속도</em>' : ''}`;
  const html = `<span class="ad-ico ${autod.mode === 2 ? 'auto' : ''}">${autod.mode === 2 ? '🤖' : '⟳'}</span><div><b>${lim}<small>km/h</small>${tags}</b><small>${autod.status}${lim < autod.set ? ' · 구간 제한' : ''}${autod.manual && r && autod.set > r.limit ? ` · 제한 ${r.limit} 초과` : ''}</small></div><div class="ad-spd"><button data-ad="dn" title="속도 -5 (-)">−</button><button data-ad="auto" class="${autod.autoSpd ? 'on' : ''}" title="제한속도 따라가기 (Y)">제한</button><button data-ad="up" title="속도 +5 (+)">＋</button></div><button class="ad-set" data-ad="set" title="자율주행 고르기">⚙</button><div class="ad-gap"><i class="car"></i>${[0, 1, 2, 3].map((k) => `<i class="${k <= autod.gapI ? 'on' : ''}"></i>`).join('')}${autod.lead && autod.lead.gap < 80 ? '<i class="car lead"></i>' : ''}</div>`;
  if (el.innerHTML !== html) el.innerHTML = html;
}
// 멀리 떨어진 내 차를 가까운 도로로 부르기
function callCar() {
  const P = G.P;
  let best = null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const e of edgesNear(P.px + dx * 60, P.pz + dz * 60)) {
    if (e.elevated || e.ramp) continue;
    const s = clamp((P.px - e.a.x) * e.dir.x + (P.pz - e.a.z) * e.dir.z, 0, e.len);
    const d = Math.hypot(e.a.x + e.dir.x * s - P.px, e.a.z + e.dir.z * s - P.pz);
    if (!best || d < best.d) best = { e, s, d };
  }
  if (!best || best.d > 120) return toast('근처에 차를 세울 도로가 없어요', 'warn');
  const Ls = W.links.filter((L) => L.edge === best.e);
  const sOf = (L) => clamp(L.from === best.e.a ? best.s : L.len - best.s, L.s0 + 2, Math.max(L.s0 + 2, L.s1 - 2));
  const dOf = (L) => { const q = lanePos(L, L.n - 1, sOf(L)); return Math.hypot(q.x - P.px, q.z - P.pz); };
  const L = Ls.sort((a, b) => dOf(a) - dOf(b))[0];
  if (!L) return;
  const q = lanePos(L, L.n - 1, sOf(L));
  placePlayer(q.x, q.z, L.heading, 'surface');
  toast(`🚗 내 차를 불렀어요 — ${best.e.name || '도로'}에 세워 뒀어요`, 'good', 2500);
}
function fuelZone() { const P = G.P; return zoneAt(P.sim.x, P.sim.z, P.spec.ev ? 'ev' : 'fuel'); }
function enterFoot() {
  const P = G.P;
  P.onFoot = true;
  P.person = buildAvatar(S.avatar);
  scene.add(P.person);
  const s = Math.sin(P.sim.heading), c = Math.cos(P.sim.heading);
  const side = P.spec.type === 'bus' ? -1 : 1; // 버스는 앞문(오른쪽)으로 내림
  P.px = P.sim.x + c * side * (P.wid / 2 + 0.9) + s * (P.len / 2 - 1.2);
  P.pz = P.sim.z - s * side * (P.wid / 2 + 0.9) + c * (P.len / 2 - 1.2);
  P.ph = P.sim.heading; P.pphase = 0; P.plevel = P.sim.level;
  if (P.obj.doors.length) P.obj.doors[0].target = 1;
  toast('🚶 걸어서 둘러보세요. 차 옆에서 E를 누르면 다시 타요', 'info');
}
function exitFoot(silent) {
  const P = G.P;
  P.onFoot = false;
  if (P.person) scene.remove(P.person);
  P.person = null;
  if (P.obj.doors.length) P.obj.doors[0].target = 0;
  if (!silent) toast('🚗 탑승!', 'info', 900);
}

// ===================== 메시지 =====================
// 📱 화면 버튼으로 하는 기기(태블릿)에서는 자판 글쇠 이름을 빼고 알려 줘요: 'E: 가게 들어가기' → '👆 가게 들어가기' · '시동 버튼(I)' → '시동 버튼'
const padTxt = (t) => (typeof t === 'string' && document.body.classList.contains('pads') ? t.replace(/\bE: /g, '👆 ').replace(/ ?\(([A-Z])\)/g, '').replace(/ · C: 카메라/, '') : t);
function toast(msg, kind = 'info', ms = 3200) {
  msg = padTxt(msg);
  const box = $('#toasts');
  const d = document.createElement('div');
  d.className = 'toast ' + kind; d.innerHTML = msg;
  // 같은 말은 한 번만 · 한꺼번에 2개까지만 (앞이 가리지 않게)
  for (const o of [...box.children]) if (o.innerHTML === d.innerHTML) o.remove();
  box.appendChild(d);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, ms);
}
function hint(t) { t = padTxt(t); const h = $('#hint'); if (h.textContent !== t) h.textContent = t; h.classList.remove('hidden'); G.hintT = 0.4; }
// 돈 쉽게 벌기: 모든 보상 3배
const EARN_MULT = 3;
function addMoney(n, reason) { n = Math.round(n * EARN_MULT * (n > 0 ? (evOn('double') ? 2 : 1) * (S.gm && S.gm.tip && isAdmin() ? 2 : 1) * ((evOn('rain') || evOn('snow')) && G.mission && G.mission.route ? 1.5 : 1) * (evOn('night') && G.mission && G.mission.route ? 1.3 : 1) : 1)); S.money += n; if (reason) toast(`<b>+${won(n)}</b> ${reason}`, 'money'); saveSoon(); return n; }
// 💸 과태료 · 범칙금: 달리는 동안에는 아무 말 안 하고 적어만 두었다가, 운행이 끝나면 고지서로 한 번에 정산해요
const plain = (t) => t.replace(/^[^가-힣A-Za-z]*/, '');
function fine(n, reason, kind) {
  if (G.demo) return;
  if (ctx.sirenOn && !/충돌|사고/.test(reason)) return; // 긴급 출동 중 (사이렌): 신호 · 속도 위반 면제
  n = Math.round(n * 0.5);
  if (G.mission && !G.mission.done && G.state === 'play') { (G.bill || (G.bill = [])).push({ n, k: kind || plain(reason).split(/[!(·—]/)[0].trim(), t: env ? env.hour : 0 }); return; }
  if (freeFines()) return;
  S.money = Math.max(0, S.money - n); toast(`<b>-${won(n)}</b> ${reason}`, 'bad'); saveSoon(); }
const freeFines = () => !!(S.settings.easy || (S.gm && S.gm.nofine && isAdmin()));
// 운행 끝: 모아 둔 것을 같은 것끼리 묶어 정산. 돌려주는 것: { rows: [[이름, 횟수, 돈]…], sum, free }
function settleFines() {
  const B = G.bill; G.bill = null; if (!B || !B.length) return null;
  const by = new Map(); for (const b of B) { const q = by.get(b.k) || { k: b.k, c: 0, n: 0 }; q.c++; q.n += b.n; by.set(b.k, q); }
  const rows = [...by.values()].sort((a, b) => b.n - a.n), sum = rows.reduce((a, b) => a + b.n, 0), free = freeFines();
  if (!free) { S.money = Math.max(0, S.money - sum); saveSoon(); }
  return { rows, sum, free, why: S.settings.easy ? '쉬운 운전 모드라 0원' : '마스터 모드라 0원' };
}
let saveTimer = null;
function saveSoon() { if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; save(); }, 1500); }

// ===================== 모드 시작 =====================
function quest(id, n) { questAdd(S, id, n, (q) => { toast(`📋 일일 퀘스트 완료: <b>${q.t}</b> — 메뉴의 퀘스트에서 보상을 받으세요!`, 'good', 4500); audio.coin(); saveSoon(); }); }
const ctx = {
  scene, audio, toast, hint, addMoney, fine, save: S, quest, bc: { stopAnnounce: (a, b, c) => BC().stopAnnounce(a, b, c) }, careerFare: (f) => { if (!G.careerDrive) return false; careerDriveFare(f); return true; }, careerKind: () => { if (G.careerDrive && S.career) S.career.rep = Math.min(100, S.career.rep + 0.3); },
  get P() { return G.P; },
  key: (...c) => key(...c),
  kbTip: () => ((G.kbT ?? -99) > G.simT - 60 && G.P && !G.P.onFoot && !autod.on ? ' · ⌨️ − 키: 속도 낮추기' : ''), // 키보드로 운전 중일 때만: 천천히 가는 법
  get grip() { return env.grip; },
  setTouch: (k, v) => { G.touch[k] = v; if (!v) G.pedalAmt && (G.pedalAmt[k] = 1); },
  streamAt: (x, z) => { try { buildBuildingsNear(x, z, 500); buildCorridorNear(x, z); } catch (e) { /* 무시 */ } },
  stampFx: (s, n, N) => stampFx(s, n, N),
  get inGwangju() { return true; },
  get road() { return G.road; },
  navInfo: () => (nav && nav.active ? G.navInfo : null),
  navLen: (from, dest) => { try { const r = nav.plan(from, dest, nav.mode); return r ? r.total : Infinity; } catch (e) { return Infinity; } }, // 길 안내로 가면 몇 m인지 (차고지가 너무 돌아가야 하는 곳인지 볼 때)
  get traffic() { return traffic; },
  get input() { return { handbrake: key('Space') || (G.P && G.P.park) }; },
  // 자유 주행의 '새 장소 찾기' 카드는 화면을 가려서 숨김 (찾으면 알림으로만)
  setMission(html) { if (G.modeId === 'free') html = ''; if (html !== G.missionHTML) { G.missionHTML = html; $('#mission').innerHTML = html; $('#mission').classList.toggle('empty', !html); } },
  placePlayer: (x, z, h, lv) => placePlayer(x, z, h, lv),
  get nav() { return nav; },
  laneNear: (x, z, R) => laneNear(x, z, R),
  hubCurb: (h) => hubCurb(h),
  // 이동 장면 (고속도로 빨리 가기 등): reg 가 있으면 그 도시 지도를 받으며 기다려요
  tripScene: async (trip, from, reg) => {
    const prev = G.state; G.state = 'trip'; $('#hud').classList.add('hidden');
    let ok = true;
    try { await playTrip(trip, from, async () => { if (reg) ok = !!(await W.ensureRegion(reg)); }); } catch (e) { ok = false; }
    if (env) env.hour = (env.hour + trip.min / 60) % 24;
    G.state = 'play'; $('#hud').classList.remove('hidden'); void prev;
    return ok;
  },
  get hour() { return env.hour; },
  say: (t) => { if (S.settings.voice !== false) audio.speak && audio.speak(t, true); },
  summary(d) {
    { const D = S.stats.done || (S.stats.done = {}); const id = d.mode || G.modeId || 'free'; D[id] = (D[id] || 0) + 1; if (d.grade === 'S') D.S = 1; saveSoon(); }
    G.state = 'pause';
    audio.engine({ on: false });
    d.bill = settleFines(); if (d.rows) d.rows = d.rows.filter((r) => r[0] !== '벌금');
    summaryModal(d).then(async (i) => {
      if (i === 2) { // 🧽 차고지 정비
        const r = await openDepot({ busName: d.busName, color: G.P && G.P.own && G.P.own.livery ? '#36d1c4' : '#36d1c4', audio });
        if (r.pay) addMoney(r.pay, r.all ? '🧽 차고지 정비 완벽!' : '🧽 차고지 정비');
        if (r.all && G.P && G.P.own && !G.P.own.temp) { G.P.own.damage = 0; save(); }
        toast(r.all ? '🚌 버스 상태 100%! 내일도 안전 운행해요' : '정비를 마쳤어요', 'good', 3000);
        toMenu(); return;
      }
      if (i === 0) toMenu();
      else { endMission(); G.mission = new FreeMission(); G.mission.start(ctx); G.state = 'play'; }
    });
  },
};
function endMission() { try { police.remove(); } catch (e) { /* 아직 준비 전 */ }
  { const b = settleFines(); if (b && !b.free) toast(`🧾 과태료 정산 <b>-${won(b.sum)}</b> · ${b.rows.map((r) => r.k + (r.c > 1 ? ` ×${r.c}` : '')).join(' · ')}`, 'info', 4200); } // 중간에 그만둬도 여기서 정산
  if (G.mission) G.mission.dispose(scene); G.mission = null; G.missionHTML = ''; $('#mission').innerHTML = ''; if (nav && nav.auto) nav.stop(true); G.navKey = null;
  try { if (autod && autod.mode) autod.off(); } catch (e) { /* 아직 준비 전 */ } } // 앞 운행의 자율주행 상태(가던 길 · 정한 속도 · 그려 둔 길)가 다음 운행에 남지 않게: 새 운행은 꺼진 채로 시작

// 다른 도시에 가까워지면 (8km) 그 도시 지도를 미리 받아 붙임
function autoRegions(px, pz) {
  for (const d of W.regionDefs || []) if (d.solo && d.B && px > d.B.x0 - 300 && px < d.B.x1 + 300 && pz > d.B.z0 - 300 && pz < d.B.z1 + 300) return; // 따로 떨어진 작은 도시 안에서는 옆 큰 도시 지도를 저절로 받지 않아요
  for (const d of W.regionDefs || []) {
    if (d.promise || !d.B || d.solo) continue;
    const dx = Math.max(d.B.x0 - px, 0, px - d.B.x1), dz = Math.max(d.B.z0 - pz, 0, pz - d.B.z1);
    if (Math.hypot(dx, dz) < 8000) W.ensureRegion(d.id).then((ok) => { if (ok) toast(`🗺️ <b>${d.name}</b> 지도를 불러왔어요. 고속도로가 ${d.name} 시내 도로로 이어져요.`, 'good', 3500); });
  }
}
// 아직 안 불러온 도시가 필요하면 (그 도시에서 출발 · 그 도시 버스 노선) 지도를 먼저 받음
function regionNeeded(modeId, opts) {
  const mode = MODES.find((m) => m.id === modeId);
  if (mode && mode.veh === 'bus') {
    const r = (W.routes || []).find((x) => x.id === opts.route) || (W.pendingRoutes || []).find((x) => x.id === opts.route);
    return r && r.region && !W.regionDefs.find((d) => d.id === r.region).loaded ? r.region : null;
  }
  const sp = W.spawns[S.world.spawn];
  return sp && sp.lazy ? sp.lazy : null;
}
function loadRegionThen(id, fn) {
  const def = W.regionDefs.find((d) => d.id === id);
  toast(`🗺️ <b>${def ? def.name : id}</b> 지도를 받는 중이에요... (처음 한 번만)`, '', 4000);
  W.ensureRegion(id).then((ok) => { if (ok) fn(); else toast('지도를 받지 못했어요. 잠시 뒤 다시 해 주세요.', 'bad', 3000); });
}
// 🚇 지하철(3D): 운전하기 · 역에 들어가 타기. 땅 위 세상은 잠깐 멈춰 두고 땅속 세상을 그려요
let metro3 = null, metroPrev = 'menu';
function metro3d() {
  if (metro3) return metro3;
  metro3 = window.__metro3 = new Metro3D({ renderer, audio, S, lite: LITE, save: () => save(), quest: (id, n) => quest(id, n), hour: () => env.hour, loadCity: (id) => W.ensureRegion(id).catch(() => false),
    onClose: () => { document.body.classList.remove('metro3'); if (metroPrev === 'play' && G.P) { G.state = 'play'; hideAll(); $('#hud').classList.remove('hidden'); } else toMenu(); },
    onExit: (L, i) => { // 그 역 입구로 나와서 걸어 다녀요
      if (L.ktx) return exitHsr(L.st[i]); // 🚄 KTX · SRT 역: 그 도시의 기차역 앞으로
      if (!G.mission) startMode('free'); G.state = 'play'; hideAll(); $('#hud').classList.remove('hidden'); const q = L.st[i], reg = L.city === 'gwangju' ? null : L.city; let b = null, bd = 1e9; for (const s of transit.stations) { if ((s.line.region || null) !== reg) continue; const d = Math.hypot(s.x - q.x, s.z - q.z) + (s.name === q.name ? 0 : 60); if (d < bd) { bd = d; b = s; } }
      const at = b && bd < 700 ? b : { x: q.x, z: q.z, h: 0, name: q.name }, l = laneNear(at.x, at.z, 200); if (!G.P.onFoot) { if (l) placePlayer(l.x, l.z, l.heading); enterFoot(); }
      const P = G.P; P.px = at.x - Math.sin(at.h || 0) * 3.5; P.pz = at.z - Math.cos(at.h || 0) * 3.5; P.ph = at.h || 0; P.plevel = 'surface'; G.camHeading = at.h || 0; G.lookYaw = 0; snapCamera(); toast(`🚉 <b>${q.name}역</b>에서 땅 위로 나왔어요`, 'good', 2600); } });
  return metro3;
}
// 🚄 고속열차에서 내려 역 밖으로: 그 도시 지도를 불러오고 기차역 앞에 걸어서 나와요
async function exitHsr(st) {
  const hub = st.hub; if (!G.mission) startMode('free'); hideAll(); G.state = 'trip'; toast(`🗺️ <b>${hub.name}</b> 둘레 지도를 불러오는 중…`, 'info', 6000);
  try { if (nav) nav.stop(true); } catch (e) { /* 무시 */ } refreshMoneyHud();
  try { if (hub.reg) await W.ensureRegion(hub.reg); } catch (e) { /* 지도를 못 받아도 역 앞에는 세워 줌 */ }
  const q = hubCurb(hub) || { x: hub.x, z: hub.z, heading: 0 }, P = G.P;
  if (P.onFoot) exitFoot(true); placePlayer(q.x, q.z, q.heading); G.state = 'play'; $('#hud').classList.remove('hidden'); enterFoot(); snapCamera();
  const sn = /역$/.test(st.name) ? st.name : st.name + '역', same = hub.kind === 'rail' && hub.name.replace(/역$/, '').includes(st.name.replace(/\(.*\)/, ''));
  toast(`🚄 <b>${same ? hub.name : sn}</b>에서 밖으로 나왔어요${same ? '' : ` (${hub.name} 앞)`} · 내 차는 바로 옆에 세워 뒀어요 (E: 타기)`, 'good', 4000); save();
}
function openMetro(kind, L, i) {
  metroPrev = G.state === 'play' ? 'play' : 'menu'; const m = metro3d(); if (metroPrev === 'menu') { audio.init(); endMission(); }
  audio.engine({ on: false }); audio.horn(false); toggleBigMap(false); hideAll(); $('#hud').classList.add('hidden'); G.state = 'metro';
  if (kind === 'walk' && L) m.startWalk(L, i); else m.menu(kind);
}
function startMode(modeId, opts = {}) {
  try { if ((modeId === 'realbus' || modeId === 'free') && !(opts && (opts.customMap || opts.myMap))) localStorage.setItem('rk_last', JSON.stringify({ id: modeId, o: { route: opts && opts.route, dir: opts && opts.dir, region: opts && opts.region } })); } catch (e) { /* 지난번 놀이 기억 (▶ 바로 출발) */ }
  if (!app.ready) { app.whenReady(() => startMode(modeId, opts)); return; }
  if (modeId === 'metrodrive') { if (G.state === 'play') { endMission(); G.state = 'menu'; } openMetro('drive'); return; }
  if (!storyGate(modeId)) return;
  { const need = regionNeeded(modeId, opts); if (need) { loadRegionThen(need, () => startMode(modeId, opts)); return; } }
  audio.init();
  endMission();
  const mode = MODES.find((m) => m.id === modeId);
  let own = ownedBy(S.current);
  G.routeForSign = null;
  if (mode.veh === 'bus') {
    const reg0 = opts.region || null;
    const route0 = W.routes.find((r) => r.id === opts.route && (r.region || null) === reg0) || (!reg0 && opts.route && W.gjRegister && W.gjRegister(opts.route)) || (W.custom ? null : W.routes.find((r) => r.id === opts.route)); // 내 지도에서는 다른 도시의 같은 번호 노선으로 새지 않게
    // 태블릿: 이 노선 기점이 지금 불러온 지도 밖이면 (다른 노선으로 바꿔 달리지 말고) 기점 쪽 지도로 다시 불러오기
    if (!route0 && opts.route && LITE && W.routeHome && W.routeHome(opts.route) && !opts.cutOk) {
      const home = W.routeHome(opts.route);
      G.movingMap = true; S.world.lastPos = { x: home.center.x, z: home.center.z };
      try { localStorage.setItem('rk_autostart', JSON.stringify({ mode: modeId, route: opts.route, bus: opts.bus, dir: opts.dir, region: opts.region || null, from: home.from, t: Date.now() })); } catch (e) { /* 무시 */ }
      GL.title = `${opts.route}번 · ${home.from} 기점으로`; goLoad(true, 0, '기점 둘레 지도로 옮기는 중');
      save(); setTimeout(() => location.reload(), 300);
      return;
    }
    // 노선을 못 만들었으면 다른 노선으로 몰래 바꾸지 말고 알려 줘요
    if (!route0 && opts.route) { toast(`😢 ${opts.route}번 노선 길을 아직 못 이었어요 — 잠시 뒤 다시 눌러 주세요`, 'warn', 4200); GL.hold = false; GL.busy = false; goLoad(false); G.state = 'menu'; openBusSetup(); return; }
    const route = route0 || W.routes[0];
    G.routeForSign = route;
    const WR = withLinks(route) || route;
    const T = BUS_TYPES[route.type] || BUS_TYPES.trunk;
    G.careerDrive = false;
    G.busFuel = opts.fuel || S.settings.busFuel || 'auto';
    const cb = opts.bus === 'career' ? careerBusFor(route.id) : null;
    if (cb) { own = { uid: -5, id: cb.id, color: '#ffffff', wheel: 'std', plate: cb.plate, tune: { engine: 0, brake: 0, handling: 0 }, livery: cb.livery, company: cb.company, busCfg: cb.busCfg, fuel: 100, trim: 0, opts: [], temp: true }; G.careerDrive = true; }
    else if (opts.bus === 'company' || !ownedBy(opts.bus)) own = { uid: -1, id: routeModelOf(WR) || T.models[0], color: '#ffffff', wheel: 'std', plate: randomPlate('bus'), tune: { engine: 0, brake: 0, handling: 0 }, livery: WR && WR.gj ? WR.livery : route.type === 'trunk' && Math.random() < 0.35 ? 'teal' : T.livery, company: companyNameOf(WR), fuel: 100, temp: true };
    else own = ownedBy(opts.bus);
    if ((modeId === 'express' || modeId === 'xbus') && own.uid === -1 && BY_ID.km_coach) { own.id = 'km_coach'; own.livery = BY_ID.km_coach.livery || 'sky'; } // 직행 · 시외: 우등 고상버스
  } else if (mode.veh === 'car' && BY_ID[own.id].type === 'bus') {
    own = S.owned.find((o) => BY_ID[o.id].type === 'car') || own;
  }
  if (modeId === 'ems') own = { uid: -3, id: 'hb_staria', color: '#f4f4f2', wheel: 'std', plate: '119 응급', tune: { engine: 1, brake: 1, handling: 0 }, fuel: 100, trim: 0, opts: ['hud'], temp: true };
  if (modeId === 'fire') own = { uid: -6, id: 'hb_terra', color: '#c81e1e', wheel: 'std', plate: '119 소방', tune: { engine: 1, brake: 1, handling: 0 }, fuel: 100, trim: 0, opts: ['hud'], temp: true };
  if (modeId === 'police') own = { uid: -7, id: 'hb_soren', color: '#f4f4f2', wheel: 'std', plate: '112 경찰', tune: { engine: 1, brake: 1, handling: 0 }, fuel: 100, trim: 0, opts: ['hud'], temp: true };
  // 🌅 첫차 · 🌙 막차: 시계를 그 시각으로 (실제 시각 대신)
  G.shiftHour = (mode.veh === 'bus' && opts.shift) ? opts.shift : null; CLK.game = !!G.shiftHour;
  if (G.shiftHour) { S.world.hour = G.shiftHour === 'first' ? 5.33 : 23.17; }
  G.modeId = modeId;
  if (own && BY_ID[own.id] && BY_ID[own.id].type === 'bus') own = { ...own, busFuel: G.busFuel || 'auto' };
  setPlayer(own);
  const route = G.routeForSign;
  // 📍 태블릿 지도는 내 동네 둘레만 있어서 긴 노선은 잘린 구간만 달려요 → 실제 기점부터 달리고 싶으면 지도를 기점 쪽으로 다시 불러와요
  // 📍 태블릿 지도는 동네 둘레만 있어서 긴 노선은 잘려요 → 실제 기점이 지도 밖이면 묻지 않고 기점 쪽 지도로 옮겨서 기점부터 출발
  // 기점은 지도 안이어도 종점 쪽이 잘렸으면(98-1 증심사 등) 노선 띠를 붙여 다시 불러와요 → 끝까지 운행
  if (route && route.liteCut && route.realFrom && (modeId === 'bus' || modeId === 'realbus') && !opts.cutOk) {
    G.movingMap = true; S.world.lastPos = { x: route.realCenter.x, z: route.realCenter.z };
    try { localStorage.setItem('rk_autostart', JSON.stringify({ mode: modeId, route: route.id, bus: opts.bus, dir: opts.dir, region: opts.region || null, from: route.realFrom, t: Date.now() })); } catch (e) { /* 무시 */ }
    GL.title = `${route.id}번 · ${route.realFrom} 기점으로`; goLoad(true, 0, '기점 둘레 지도로 옮기는 중');
    save(); setTimeout(() => location.reload(), 300);
    return;
  }
  let m;
  switch (modeId) {
    case 'bus': m = new BusRouteMission(withLinks(route, opts.dir), { noDepot: !!opts.noDepot, forceDepot: !!opts.forceDepot, shift: opts.shift, story: !!opts.story && storyOn() }); break;
    case 'stopping': m = new BusRouteMission(withLinks(route, opts.dir), { precision: true, story: !!opts.story && storyOn() }); break;
    case 'passenger': m = new CharterMission(); break;
    case 'express': m = new ExpressMission({ lite: ULTRA }); break;
    case 'xbus': m = new HighwayBusMission({ plan: opts.plan, lite: LITE }); break;
    case 'treasure': m = new TreasureMission(); break;
    case 'highway': m = new CheckpointMission('highway'); break;
    case 'mountain': m = new CheckpointMission('mountain'); break;
    case 'parking': m = new ParkingMission(); break;
    case 'ugparking': m = new ParkingMission('ug'); break;
    case 'taxi': m = new TaxiMission(); break;
    case 'delivery': m = new DeliveryMission(); break;
    case 'license': m = new LicenseMission(); break;
    case 'ems': m = new EmergencyMission(); break;
    case 'fire': m = new EmergencyMission('fire'); break;
    case 'police': m = new EmergencyMission('police'); break;
    case 'duo': m = new DuoMission(); break;
    case 'realbus': m = new BusRouteMission(withLinks(route, opts.dir), { shift: opts.shift }); break;
    default: m = new FreeMission(mode.name);
  }
  if (m instanceof FreeMission || m instanceof TreasureMission || m instanceof TaxiMission || m instanceof DeliveryMission || m instanceof LicenseMission || m instanceof EmergencyMission || m instanceof DuoMission) placeAt(W.spawns[S.world.spawn] || W.spawns.city);
  G.mission = m;
  m.start(ctx);
  env.hour = S.world.hour; env.setWeather(S.world.weather);
  for (const a of traffic.cars) { a.active = false; a.obj.group.visible = false; } traffic.blobClear();
  traffic.initialPlace(G.P.sim.x, G.P.sim.z, desiredTraffic());
  G.state = 'play';
  try { homeMarker(); } catch (e) { /* 무시 */ }
  hideAll();
  $('#hud').classList.remove('hidden');
  const touch = matchMedia('(pointer: coarse)').matches;
  if (!touch && !(G.mission && G.mission.route)) toast(`<b>${mode.name}</b> 시작! W/S 가속·브레이크, A/D 핸들, C 카메라, F1 도움말`, 'info', 4000);
  if (G.P.spec.type === 'bus') { G.camMode = 1; if (!touch && !S.seenBusKeys) { S.seenBusKeys = true; toast('🚌 1: 앞문 · 2: 뒷문 · C: 카메라', 'info', 4000); } }
  // 🚇 지하철 타기: 가까운 역 입구 앞에 걸어서 서요
  if (modeId === 'metro' && transit && transit.stations && transit.stations.length) {
    const sim = G.P.sim, sts = transit.stations.slice().sort((a, b) => Math.hypot(a.x - sim.x, a.z - sim.z) - Math.hypot(b.x - sim.x, b.z - sim.z));
    const s0 = sts[0], q = laneNear(s0.x, s0.z, 200);
    if (q) placePlayer(q.x, q.z, q.heading);
    enterFoot(); G.P.px = s0.x + Math.sin(s0.h || 0) * 3; G.P.pz = s0.z + Math.cos(s0.h || 0) * 3;
setTimeout(() => { if (G.state === 'play' && G.modeId === 'metro') openMetro('ride'); }, 60);
  }
}
// 실제 노선은 한 방향씩 운행 (기점 → 종점 / 종점 → 기점) — 순환 X
function withLinks(r, dir) { const reg = r.region || null; const R = W.routes.find((x) => x.id === r.id && (x.region || null) === reg) || (!reg && W.gjRegister && W.gjRegister(r.id)) || W.routes.find((x) => x.id === r.id); /* 같은 번호라도 도시가 같은 노선 (광주 1003 ≠ 부산 1003) */ const R2 = R && R.nOut ? routeDir(R, dir ? 1 : 0) : R; return R2 && (R2.type === 'express' || /^급행/.test(R2.id)) ? expressify(R2) : R2; }
// ⏩ 급행: 큰 정류장(역 · 터미널 · 사거리 · 시장 · 병원 · 대학 · 관공서 · 갈아타는 곳)에만 서고 나머지는 지나가요
const EXP_MAJOR = /역|터미널|사거리|오거리|삼거리|시장|병원|대학|대교|시청|구청|도청|광장|공원|백화점|환승|차고지|공영|지구$|센터/;
function expressify(R) {
  const S0 = R.stops; if (!S0 || S0.length < 6) return R;
  const d = (a, b) => Math.hypot(a.curb.x - b.curb.x, a.curb.z - b.curb.z);
  const score = (st) => (EXP_MAJOR.test(st.name || '') ? 2 : 0) + Math.min(3, Math.max(0, (st.routes || []).length - 1)) * 0.6;
  const keep = new Set([0, S0.length - 1]); let last = 0;
  for (let i = 1; i < S0.length - 1; i++) {
    const g = d(S0[last], S0[i]), sc = score(S0[i]), gn = d(S0[i], S0[i + 1]);
    if ((sc >= 2 && g >= 650) || (sc >= 1.2 && g >= 1100) || g + gn >= 1900) { keep.add(i); last = i; }
  }
  const stops = S0.filter((_, i) => keep.has(i)), pass = S0.filter((_, i) => !keep.has(i));
  if (stops.length < 2 || !pass.length) return R;
  return { ...R, stops, passStops: pass, express: true, stopLinks: new Set(stops.map((st) => st.link.id)) };
}
function pause() { if (G.state !== 'play') return; G.state = 'pause'; audio.engine({ on: false }); audio.horn(false); { const d = document.querySelector('#s-pause .p-more'); if (d) d.open = false; } try { toggleSky(false); } catch (e) { /* 아직 준비 전 */ } show('pause'); }
// 주행 중 🔧 → 구성(튜닝) 창: 지금 타는 차(회사 버스 포함)에 바로 적용
function openCfg() {
  if (G.state !== 'play' || !G.P || G.P.onFoot) return;
  G.state = 'pause'; audio.engine({ on: false }); audio.horn(false);
  const box = $('#cfgpanel'); box.classList.remove('hidden');
  const close = () => { box.classList.add('hidden'); box.innerHTML = ''; G.state = 'play'; };
  renderConfig(box, G.P.spec, G.P.own, { onClose: close, onSaved: () => { reloadSim(); close(); } });
}
function reloadSim() {
  const P = G.P, o = P.sim;
  const n = new VehicleSim(P.spec, cfgOwn(P.own, P.spec));
  for (const k of ['x', 'z', 'heading', 'vx', 'vz', 'vl', 'vs', 'steer', 'yawRate', 'gear', 'gearN', 'rpm', 'mg', 'level', 'py', 'odo', 'pitch', 'rollA', 'stalled']) if (o[k] !== undefined) n[k] = o[k];
  n.basePower = n.power; if (isAdmin() && S.gm && S.gm.boost > 1) n.power *= S.gm.boost;
  P.sim = n;
  document.body.classList.toggle('nos', !!n.cfg.nitro);
}
function resume() {
  if (G.state !== 'pause') return;
  hideAll(); $('#cfgpanel').classList.add('hidden');
  if (G.dirtyVehicle && G.P && !G.P.own.temp) {
    G.dirtyVehicle = false;
    const o = ownedBy(S.current);
    if (o && (!G.mission || G.mission instanceof FreeMission || (BY_ID[o.id].type === G.P.spec.type))) setPlayer(o);
  }
  G.state = 'play';
  $('#hud').classList.remove('hidden');
}
function toMenu() {
  if (G.shop) exitShop(); endMission(); G.shiftHour = null; CLK.game = false;
  closePick(); G.state = 'menu'; document.body.dataset.state = 'menu';
  $('#hud').classList.add('hidden');
  toggleBigMap(false);
  audio.engine({ on: false }); audio.horn(false);
  try { speechSynthesis.cancel(); } catch (e) { /* 무시 */ }
  if (nav) nav.stop(true);
  $('#navui').classList.add('hidden'); $('#nav-bar').classList.add('hidden'); $('#camwarn').classList.add('hidden');
  G.routeForSign = null;
  setPlayer(ownedBy(S.current));
  placeAt(W.spawns.city);
  save();
  show('title');
}
function desiredTraffic() {
  setBaseJam({ low: 0.48, normal: 0.56, high: 0.68, jam: 0.8 }[evOn('jam') ? 'jam' : S.settings.traffic] ?? 0.6); // 교통량 설정이 클수록 낮에도 큰길이 더 막혀요
  if (S.gm && S.gm.noTraffic && isAdmin()) return 0; // 👑 차 없음
  const base = Math.round(({ low: 70, normal: 130, high: 200, jam: 300 }[evOn('jam') ? 'jam' : S.settings.traffic] || 75) * (ULTRA ? 0.5 : LITE ? 0.8 : Q === 'low' ? 0.85 : Q === 'medium' ? 0.95 : 1));
  const h = env ? env.hour : 12;
  const m = (h >= 7 && h < 9.5) || (h >= 17.5 && h < 19.5) ? 1.45 : h < 5 ? 0.35 : h >= 22 ? 0.6 : 1; // 출퇴근 시간엔 차가 훨씬 많아요
  const hw = (G.road && G.road.edge && G.road.edge.corr ? 0.55 : 1) * (G.shiftHour ? 0.45 : 1); // 서울 가는 고속도로는 길이 하나라 덜 촘촘하게 · 첫차/막차는 한산하게
  const seoul = G.road && G.road.edge && G.road.edge.reg === 'seoul' && h >= 7 && h <= 22 ? 1.4 : 1; // 🏙️ 서울 시내: 낮 내내 차가 빽빽 (가까운 막히는 길에 몰려 서요)
  // 서울 낮: 교통량 설정이 '적게'여도 꽉 막힌 느낌이 나게 최소 대수를 둬요 (기기 성능에 맞춰)
  const floor = seoul > 1 && !G.shiftHour ? (ULTRA ? 64 : LITE ? 100 : Q === 'low' ? 130 : 230) : 0;
  return Math.min(traffic ? traffic.cars.length : 60, Math.max(floor, Math.round(base * Math.max(m, seoul) * hw)));
}
// 아직 지도를 받지 않은 도시: 그림으로 그린 도시 풍경
function skylineThumb(id, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  let seed = id.length * 97 + id.charCodeAt(0); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#16233f'); sky.addColorStop(0.55, '#3d4f86'); sky.addColorStop(0.8, '#e98b62'); sky.addColorStop(1, '#f6c27a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * h * 0.45, 1.5, 1.5); }
  const base = h * 0.82;
  if (id === 'seoul') { // 남산 + 타워 · 롯데월드타워
    g.fillStyle = '#1b2440'; g.beginPath(); g.moveTo(10, base); g.quadraticCurveTo(70, base - 90, 130, base); g.fill();
    g.fillRect(68, base - 150, 5, 70); g.fillRect(63, base - 110, 15, 8);
    g.beginPath(); g.moveTo(178, base); g.lineTo(186, base - 205); g.lineTo(194, base); g.fill();
  } else if (id === 'busan') { // 광안대교 + 해운대 고층
    g.fillStyle = '#1b2440'; for (const [x, hh] of [[150, 190], [166, 170], [182, 205]]) g.fillRect(x, base - hh, 12, hh);
    g.strokeStyle = '#8fb3ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, base - 18); g.lineTo(w, base - 18); g.stroke();
    for (const x of [60, 120]) { g.fillStyle = '#1b2440'; g.fillRect(x, base - 70, 4, 70); g.beginPath(); g.moveTo(x + 2, base - 70); g.quadraticCurveTo(x - 25, base - 30, x - 50, base - 18); g.moveTo(x + 2, base - 70); g.quadraticCurveTo(x + 30, base - 30, x + 60, base - 18); g.strokeStyle = '#8fb3ff'; g.stroke(); }
  } else { // 대전: 한빛탑
    g.fillStyle = '#1b2440'; g.fillRect(150, base - 160, 6, 160); g.beginPath(); g.arc(153, base - 150, 13, 0, Math.PI * 2); g.fill();
  }
  for (let x = 0; x < w;) {
    const bw = 14 + rnd() * 26, bh = 40 + rnd() * 120;
    g.fillStyle = '#121a30'; g.fillRect(x, base - bh, bw, bh);
    for (let yy = base - bh + 6; yy < base - 4; yy += 9) for (let xx = x + 3; xx < x + bw - 3; xx += 6) if (rnd() < 0.35) { g.fillStyle = 'rgba(255,214,140,.85)'; g.fillRect(xx, yy, 3, 4); }
    x += bw + 2;
  }
  g.fillStyle = '#0b2a3d'; g.fillRect(0, base, w, h - base);
  g.fillStyle = 'rgba(246,194,122,.35)'; for (let i = 0; i < 12; i++) g.fillRect(rnd() * w, base + 4 + rnd() * (h - base - 8), 20 + rnd() * 30, 2);
  return c.toDataURL('image/jpeg', 0.85);
}
// 구별 미리보기 사진 (실제 3D 지도를 찍어서)
function makeThumbs() {
  if (G.thumbs) return G.thumbs;
  const out = {};
  const w = 240, h = 300, pr = renderer.getPixelRatio();
  const cam = new THREE.PerspectiveCamera(58, w / h, 0.5, 2500);
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
  const g = tmp.getContext('2d');
  const size = new THREE.Vector2(); renderer.getSize(size);
  try {
    for (const d of DISTRICTS) {
      const sp = W.spawns[d.spawns[0]]; if (!sp) continue;
      if (sp.lazy) { out[d.id] = skylineThumb(d.id, w, h); continue; }
      buildBuildingsNear(sp.x, sp.z, 500); buildCorridorNear(sp.x, sp.z); buildRegionNear(sp.x, sp.z);
      const fx = Math.sin(sp.heading), fz = Math.cos(sp.heading);
      cam.position.set(sp.x - fx * 26 + fz * 6, 14, sp.z - fz * 26 - fx * 6);
      cam.lookAt(sp.x + fx * 70, 4, sp.z + fz * 70);
      env.update(0.016, sp, cam.position);
      renderer.shadowMap.needsUpdate = true;
      renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
      renderer.render(scene, cam);
      g.drawImage(renderer.domElement, 0, renderer.domElement.height - h * pr, w * pr, h * pr, 0, 0, w, h);
      out[d.id] = tmp.toDataURL('image/jpeg', 0.82);
    }
  } catch (e) { console.warn('thumbs', e); }
  renderer.setScissorTest(false); renderer.setViewport(0, 0, size.x, size.y);
  G.thumbs = out;
  return out;
}
// ---- 출발 준비 화면: 지도가 아직이면 진행 막대, 출발할 때도 잠깐 (멈춘 것처럼 보이지 않게) ----
const GL = { busy: false };
const GL_TIPS = ['🚌 정류장에 서면 앞문으로 태우고 뒷문으로 내려 줘요', '🧭 내비를 켜면 길 안내를 해 줘요', '🚦 빨간불에 멈추면 승객 만족도가 올라가요', '🏅 실제 노선을 끝까지 달리면 완주 배지를 받아요', '👫 둘이서 달리기: 화면을 나눠 같이 달려요', '🎯 정지 표시에 딱 맞춰 서면 보너스! 이어서 맞추면 더 커져요', '🤖 오른쪽 위 로봇 버튼을 누르면 자율주행이 대신 운전해요', '⏱️ 타임 트라이얼: 체크포인트를 지나 결승선까지 기록에 도전!', '💡 어두워지면 전조등이 저절로 켜져요', '🚇 지하철 · KTX도 직접 운전할 수 있어요 — 급행은 큰 역만 서요'];
function goLoad(on, p, t) {
  let el = $('#goload');
  if (!el) {
    el = document.createElement('div'); el.id = 'goload';
    el.innerHTML = `<div class="gl-card"><div class="gl-ico">🚌</div><b class="gl-t">출발 준비 중…</b><div class="gl-bar"><i></i></div><div class="gl-row"><small class="gl-s"></small><b class="gl-p"></b></div><p class="gl-tip"></p><button class="gl-x">취소하고 메뉴로</button></div>`;
    document.body.appendChild(el);
    el.querySelector('.gl-x').onclick = () => { app.waiters.length = 0; GL.busy = false; goLoad(false); };
  }
  if (on && !el.classList.contains('show')) el.querySelector('.gl-tip').textContent = GL_TIPS[Math.floor(Math.random() * GL_TIPS.length)];
  el.querySelector('.gl-t').textContent = GL.title || '출발 준비 중…';
  el.classList.toggle('show', !!on);
  el.querySelector('.gl-x').style.display = app.ready ? 'none' : '';
  if (p !== undefined && p !== null) { el.querySelector('.gl-bar i').style.width = Math.round(Math.min(1, p) * 100) + '%'; el.querySelector('.gl-p').textContent = Math.round(Math.min(1, p) * 100) + '%'; }
  if (t) el.querySelector('.gl-s').textContent = t;
}
// 메뉴 버튼에서 출발: 준비 화면을 먼저 그리고 다음 틈에 출발 (지도가 아직이면 다 되면 자동 출발)
function startModeUI(modeId, opts = {}) {
  try { audio.init(); } catch (e) { /* 무시 */ }
  GL.busy = true;
  if (!app.ready) { goLoad(true, G.worldP || 0, '광주 실제 지도를 만드는 중이에요…'); app.waiters.push(() => startModeUI(modeId, opts)); return; }
  goLoad(true, 1, '출발 준비 중… 차 · 승객 · 신호등을 놓고 있어요');
  setTimeout(() => {
    try { startMode(modeId, opts); } catch (e) { console.error(e); toast('출발하지 못했어요: ' + e.message, 'bad', 3000); }
    setTimeout(() => { GL.busy = false; goLoad(false); }, 150);
  }, 60);
}
const app = {
  W, audio, thumbs: makeThumbs, ready: false, waiters: [], pad: padIn,
  whenReady(f) { if (app.ready) f(); else { app.waiters.push(f); goLoad(true, G.worldP || 0, '광주 실제 지도를 만드는 중이에요…'); } },
  goLoad, startModeUI, G,
  openRace() { if (race) return race.open(); return false; },
  raceObj() { return race; },
  timeTrial() { if (race) return race.solo(); return false; },
  startMode, resume, toMenu, toast, openAdmin,
  navTo(d) { nav.start(d, app.playerPose(), 'fast'); },
  stampGo(s) { const go = () => { app.navTo({ name: s.name, x: s.x, z: s.z, icon: s.icon }); toast(`🧭 <b>${s.name}</b>까지 안내할게요`, 'info', 3000); }; if (G.state === 'play' || G.state === 'pause') { resume(); go(); } else { startMode('free', {}); setTimeout(go, 600); } },
  inGame: () => G.state === 'play' || G.state === 'pause',
  applySettings() { audio.setVolume(S.settings.volume); audio.voice = S.settings.voice; applyMute(); applyEasy(); applyHudSimple(); { const cap = worldPR(); if (typeof PERF !== 'undefined' && Math.abs(cap - PERF.base) > 0.01) PERF.base = PERF.pr = cap; } G.mirrorsOn = S.settings.mirrors; },
  setTimeWeather(h, w) { if (env) { env.hour = h; env.setWeather(w); } },
  env: () => env,
  isLite: () => !!LITE,
  setVmaxAll: (v) => setVmaxAll(v),
  vmaxPanelHtml: (c) => vmaxPanelHtml(c),
  bindVmax: (r) => bindVmax(r),
  curVmax: () => (G.P && G.P.sim ? Math.round(G.P.sim.vmax * 3.6) : 0),
  clearTraffic() { if (!traffic) return; for (const a of traffic.cars) { a.active = false; a.obj.group.visible = false; } traffic.blobClear(); },
  applyBoost() { const P = G.P; if (P && P.sim && P.sim.basePower) P.sim.power = P.sim.basePower * (isAdmin() && S.gm && S.gm.boost > 1 ? S.gm.boost : 1); },
  stampList: () => STAMPS,
  refreshMoney: () => { try { refreshMoneyHud(); } catch (e) { /* 무시 */ } },
  swapVehicle(id) { const q = G.P && G.P.sim ? { x: G.P.sim.x, z: G.P.sim.z, h: G.P.sim.heading } : null; startMode('free', {}); if (q) setTimeout(() => placePlayer(q.x, q.z, q.h), 60); },
  toHub(id) { const h = HUBS.find((x) => x.id === id); if (!h) return; const q = hubCurb(h) || { x: h.x, z: h.z, heading: 0 }; placePlayer(q.x, q.z, q.heading); },
  placeAt(x, z, h = 0) { placePlayer(x, z, h); }, // 테스트 · 관리자용: 좌표로 바로 이동
  teleport(k) {
    const sp = W.spawns[k]; if (!sp) return;
    if (G.shop) exitShop();
    if (sp.lazy) { loadRegionThen(sp.lazy, () => app.teleport(k)); return; }
    if (G.mission && !(G.mission instanceof FreeMission)) { endMission(); G.mission = new FreeMission(); G.mission.start(ctx); }
    placeAt(sp);
    for (const a of traffic.cars) { a.active = false; a.obj.group.visible = false; } traffic.blobClear();
    traffic.initialPlace(G.P.sim.x, G.P.sim.z, desiredTraffic());
    hideAll(); G.state = 'play'; $('#hud').classList.remove('hidden');
  },
  onAvatarChanged() { showroom.setAvatar(S.avatar); },
  playerPose() { const P = G.P; if (!P) return { x: 0, z: 0, heading: 0 }; return P.onFoot ? { x: P.px, z: P.pz, heading: G.camHeading } : { x: P.sim.x, z: P.sim.z, heading: P.sim.heading, level: P.sim.level }; },
  playerPos() { return G.state === 'menu' ? null : app.playerPose(); },
  roadName() { return G.road && G.road.name; },
  toast: (m, k, ms) => toast(m, k, ms),
  companyName: (R) => companyNameOf(R),
  routeModel: (R) => routeModelOf(R),
  companyNames: () => (S.admin && S.admin.companies ? S.admin.companies.map((c) => c.name) : []),
  onVehicleChanged() { showroom.setFeatured(ownedBy(S.current)); if (!app.ready) return; if (G.state === 'menu') { setPlayer(ownedBy(S.current)); placeAt(W.spawns.city); } else G.dirtyVehicle = true; },
};

// 디버그용 (콘솔에서 window.__bitgoeul 로 상태 확인)
window.__bitgoeul = { drawBusNav, drawMinimap, choose, toggleClu, setClu, toggleBigMap, app, G, THREE, stepSim, obNearest, signalState, act: (k) => action(k), startBus2: (id, dir) => startMode('bus', { route: id, dir, cutOk: true }), queryColliders, pushTurnPts: planPath, view, get PERF() { return PERF; }, get sidec() { return sidec; }, camv, drawMinimap: () => drawMinimap(), setClu: (c) => setClu(c), carcoTick, WARP, roadInfoAt, lanePos, groundY, buildVehicle, BY_ID, linksFromPts, show, hideAll, get showroom() { return showroom; }, get nav() { return nav; }, get traffic() { return traffic; }, interact: () => interact(), enterFoot: () => enterFoot(), action: (c) => action(c), autod, placePlayer: (x, z, h, lv) => placePlayer(x, z, h, lv), swapCar: (own) => { const s0 = G.P.sim; const x = s0.x, z = s0.z, h = s0.heading; setPlayer(own); placePlayer(x, z, h); }, get S() { return S; }, get police() { return police; }, get W() { return W; }, get env() { return env; }, get renderer() { return renderer; }, get camera() { return camera; }, get scene() { return scene; } };

// ===================== 메인 루프 =====================
let last = performance.now();
let fpsAcc = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame); if (globalThis.__manual) { last = now; return; } // 시험용: 그리지 않고 stepSim 으로만 진행
  const rawDt = (now - last) / 1000;
  // 느린 기기(태블릿)에서도 게임 시간이 실제 시간대로: 1초에 10장까지는 그대로 따라가요 (물리는 안에서 잘게 나눠 계산)
  const dt = rawDt > 0.5 ? 0.016 : Math.min(0.1, rawDt); last = now;
  fpsAcc += rawDt; fpsN++; perfTick(rawDt);
  if (fpsAcc > 0.5) { const f = $('#fps'); f.classList.toggle('hidden', !S.settings.fps); f.textContent = `${(fpsAcc / fpsN * 1000).toFixed(1)} ms (${Math.round(fpsN / fpsAcc)} fps)`; fpsAcc = 0; fpsN = 0; }
  G.frame++;
  if (app.ready && G.P) { const P = G.P, px = P.onFoot ? P.px : P.sim.x, pz = P.onFoot ? P.pz : P.sim.z; const BR = ULTRA ? 1500 : LITE ? 2200 : Infinity; streamBuildings(px, pz, G.state === 'play' ? (Q === 'low' ? 2 : 3) : 9, BR); if (W.scatter && G.frame % 3 === 0) W.scatter.update(px, pz, Q === 'low' ? 2 : 4); if (LITE && G.frame % 120 === 60 && !(G.mission instanceof DuoMission)) pruneBuildings(px, pz, BR + 900); if (G.state === 'play' && G.frame % 2 === 0) streamCorridor(px, pz); if (G.state === 'play' && G.frame % 2 === 1) streamRegion(px, pz); if (G.state === 'play' && G.frame % 30 === 0) autoRegions(px, pz); }
  if (S.infMoney && G.frame % 30 === 0) { if (S.money < 1e15) S.money = 1e15; if (S.admin && S.admin.cash < 1e15) S.admin.cash = 1e15; } // 관리자 돈 무제한
  if (G.state === 'metro') { if (metro3 && metro3.frame(dt) && metro3.on) view.world(metro3.scene, metro3.cam, PERF.pr); return; }
  if (G.state === 'play') updatePlay(dt);
  else if (G.state === 'menu') updateMenu(dt);
  else if (G.state === 'pause') padIn.poll(dt, PAD_API); // 잠깐 멈춘 동안에도 컨트롤러의 '잠깐 멈춤' 버튼으로 이어 하기
  render();
}

// 시험용: 화면 없이 게임 시간만 빠르게 돌리기
function stepSim(dt, n, each) { for (let i = 0; i < n && G.state === 'play'; i++) { G.frame++; const s = G.P.sim; streamBuildings(s.x, s.z, 1, 700); updatePlay(dt); if (each) each(i); } }
function updateMenu(dt) {
  G.menuT += dt;
  camera.near = 0.1; camera.fov = 45;
  showroom.update(dt);
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

function playerAgent() {
  const P = G.P, s = P.sim;
  const tp = transit && transit.pos();
  const c = tp || (P.onFoot ? { x: P.px, z: P.pz } : null);
  return { y: P.y || 0, link: G.road && G.road.link, x: s.x, z: s.z, fx: Math.sin(s.heading), fz: Math.cos(s.heading), v: Math.abs(s.vl), len: P.len, wid: P.wid, cx: c ? c.x : undefined, cz: c ? c.z : undefined, claim: autod.on && !P.onFoot ? autod.claimPts : null };
}
function camInfo() { const d = new THREE.Vector3(); camera.getWorldDirection(d); return { x: camera.position.x, z: camera.position.z, fx: d.x, fz: d.z }; }

// 통행료: 개방식(요금소마다), 폐쇄식(들어올 때 통행권, 나갈 때 거리만큼: 1종 900원 + km당 44.3원, 2종 45.2원, 경차 50%)
// 하이패스 단말기: "띵" + "통행료 ○○원입니다"
function hipassSay(fee) { audio.tone(1568, 0.12, 'sine', 0.12); audio.tone(2093, 0.25, 'sine', 0.1, 0.12); if (audio.speakTerm) setTimeout(() => audio.speakTerm(`통행료 ${fee.toLocaleString()}원입니다`), 300); }
function tollFor(km) {
  const P = G.P, bus = P.spec.type === 'bus';
  let f = (bus ? 900 : 900) + km * (bus ? 45.2 : 44.3);
  if (!bus && /경/.test(P.spec.cls || '')) f *= 0.5;
  return Math.max(0, Math.round(f / 100) * 100);
}
function payToll(t) {
  const P = G.P, bus = P.spec.type === 'bus', light = !bus && /경/.test(P.spec.cls || '');
  audio.beep();
  if (t.kind === 'open') {
    const fee = Math.round((t.fee * (bus ? 1.3 : light ? 0.5 : 1)) / 100) * 100;
    S.money = Math.max(0, S.money - fee);
    toast(`🛣️ ${t.name} 하이패스 통과 <b>-${fee.toLocaleString()}원</b>`, 'money', 2200); hipassSay(fee);
    return;
  }
  if (t.kind === 'closed') {
    const tk = G.hwTicket;
    if (!tk || tk.name === t.name) {
      G.hwTicket = { name: t.name, s: t.s ?? 0, x: t.x, z: t.z, km: t.km };
      toast(`🎫 ${t.name} 진입 · 하이패스 통행권 기록 <small>(나가는 요금소에서 거리만큼 정산)</small>`, 'good', 2600);
      return;
    }
    const km = Math.abs((t.km ?? 0) - (tk.km ?? 0)) || Math.hypot(t.x - tk.x, t.z - tk.z) / 1000;
    const fee = tollFor(km);
    S.money = Math.max(0, S.money - fee);
    G.hwTicket = null;
    toast(`🛣️ ${tk.name} → ${t.name} ${km.toFixed(0)}km · 하이패스 <b>-${fee.toLocaleString()}원</b>`, 'money', 3200); hipassSay(fee);
    return;
  }
  toast(`🛣️ ${t.name} 하이패스 통과`, '', 1500);
}

function updatePlay(dt) {
  const P = G.P, sim = P.sim;
  G.simT += dt;
  if (stage && stage.on) stage.update(dt);
  if (G.frame % 20 === 5) updateLabels(camera.position.x, camera.position.z, Q === 'low' ? 170 : 260, Q === 'low' ? 90 : 160);
  if (document.body.dataset.state !== 'play') document.body.dataset.state = 'play';
  {
    const want = !P.onFoot && !G.photo && !(stage && stage.on) && (sim.gear === 'R' || camv.forced); camv.on = want;
    if (want) {
      // 뒤쪽 가장 가까운 차 · 사람까지 거리 (후방 경고음)
      const fx = Math.sin(sim.heading), fz = Math.cos(sim.heading); let nb = null;
      const chk = (a, w) => { const dx = a.x - sim.x, dz = a.z - sim.z, lon = -(dx * fx + dz * fz) - P.len / 2 - (a.len || 1) / 2; if (lon < -0.5 || lon > 6) return; if (Math.abs(dx * fz - dz * fx) > P.wid / 2 + w) return; nb = nb === null ? Math.max(0, lon) : Math.min(nb, Math.max(0, lon)); };
      for (const a of traffic.cars) if (a.active) chk(a, (a.wid || 1.8) / 2);
      for (const a of traffic.peds || []) if (a.active) chk(a, 0.4);
      camv.dist = nb;
      if (nb !== null && sim.gear === 'R') { G.pdcT = (G.pdcT || 0) - dt; if (G.pdcT <= 0) { G.pdcT = nb < 0.6 ? 0.12 : nb < 1.6 ? 0.35 : 0.7; try { audio.tone(1900, 0.06, 'sine', 0.04); } catch (e) { /* 무시 */ } } }
    }
    sideWatch(dt, P);
  }
  if (!G.bootCleared && G.simT > 25) { G.bootCleared = true; bootOk(); }
  if (SAFE_NOTE && G.simT > 2) { toast(SAFE_NOTE, 'warn', 6000); SAFE_NOTE = ''; }
  // 주행 기록 (업적용)
  if (!P.onFoot && !G.demo) {
    const dk = Math.abs(sim.vl) * dt / 1000;
    S.stats.km = (S.stats.km || 0) + dk;
    if (env.nightF > 0.5) S.stats.nightKm = (S.stats.nightKm || 0) + dk;
    if (env.w.rain) S.stats.rainKm = (S.stats.rainKm || 0) + dk;
  }
  // 태블릿: 마지막으로 운전한 광주 동네를 기억 → 다음 실행 때 그 동네를 중심으로 지도를 잘라요
  // 내 동네 자리 기억 (다음에 켤 때 그 둘레 지도를 불러와요) — 고속버스 · 고속도로 위는 내 동네가 아니니까 기억하지 않음
  if (G.frame % 300 === 0 && !G.movingMap && Math.hypot(sim.x, sim.z) < 15000 && !(G.mission && G.mission.noHome) && !(G.road && G.road.edge && G.road.edge.corr)) { const lp = S.world.lastPos; if (!lp || Math.hypot(lp.x - sim.x, lp.z - sim.z) > 300) { S.world.lastPos = { x: Math.round(sim.x), z: Math.round(sim.z) }; S.world.cityPos = S.world.lastPos; } }
  if (G.frame % 120 === 0) G.otherCity = G.otherCity || (W.regionDefs || []).some((d) => d.loaded && d.B && sim.x > d.B.x0 && sim.x < d.B.x1 && sim.z > d.B.z0 && sim.z < d.B.z1);
  if (!G.demo) ach.update(dt, G);
  globalThis.__RK_ADS = (S.admin && S.admin.up && S.admin.up.ads) || 0;
  if (Q !== 'low' || G.frame % 2 === 0) { if (!stopBis) stopBis = new StopBis(scene); stopBis.update(dt, sim.x, sim.z, G.simT, G.mission && G.mission.gap, env.hour); }
  if (G.frame % 10 === 0 && P && P.sim && !G.demo) schoolBusRule(P);
  if (bis.on) { if (G.mission && G.mission.gap) bis.update(dt, G.mission.gap, G.mission, P.sim); else { bis.toggle(false); $('#btn-bis').classList.remove('on'); } }
  document.body.classList.toggle('busroute', !!(G.mission && G.mission.gap));
  document.body.classList.toggle('isbus', !!(P && P.spec && P.spec.type === 'bus' && !P.onFoot));
  if (G.frame % 12 === 0) swRender();
  // 🚌 운전석 오른쪽 태블릿: 실제 시각 · 다음 정류장 · 앞차 / 뒷차 · 배차실 문자 (늘 켜져 있어요)
  if (P.obj.tablet && !P.onFoot && (G.frame % 20 === 3 || P.obj.tablet.fresh)) { P.obj.tablet.fresh = false;
    const M = G.mission, gp = M && M.gap, I = gp && gp.info, R = gp && gp.R, h = clockH(env.hour), hh = Math.floor(h), mm = Math.floor((h % 1) * 60), now = new Date();
    const ns = I && gp.nextStop(), A = M && M.ai, far = A && Number.isFinite(A.routeDist) ? A.routeDist : null;
    const td = {
      clock: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, ap: '', date: `${now.getMonth() + 1}월 ${now.getDate()}일 ${'일월화수목금토'[now.getDay()]}요일`,
      sky: { clear: '☀️ 맑음', cloudy: '☁️ 흐림', rain: '🌧️ 비', storm: '⛈️ 폭우', snow: '❄️ 눈', fog: '🌫️ 안개' }[env.weather] || '', temp: Math.round({ snow: -3, rain: 14, storm: 15, fog: 12 }[env.weather] ?? (8 + 10 * env.dayF)),
      info: I || null, no: R ? String(R.region && R.name ? R.name : R.id) : '', color: R && R.color, stop: !I ? '' : M.home ? '🅿️ ' + M.home.name : M.stop ? M.stop.name : ns ? ns.st.name : '-',
      dist: far === null || far < 0 ? '' : far < 1000 ? Math.round(far / 10) * 10 + 'm' : (far / 1000).toFixed(1) + 'km', msg: M && M.disp && M.t - M.disp.t < 40 ? M.disp : null,
      dest: !I && G.navInfo ? { name: G.navInfo.dest.name, rem: fmtDist(G.navInfo.remain), eta: (() => { const t = (h + G.navInfo.tRemain / 3600) % 24; return `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`; })() } : null,
    }, tb = P.obj.tablet; if (tb.setMount) tb.setMount(S.settings.tabPos || '', +S.settings.tabSize || 1, S.settings.tabCol || ''); if (!S.settings.tabCute) { S.settings.tabCute = 1; S.settings.tabSkin = 'cute'; } /* 귀여운 밝은 화면이 새 기본 (한 번만 바꿔 드려요 — 고르기 판에서 예전 어두운 색으로 되돌릴 수 있어요) */ if (setSkin(S.settings.tabSkin) && tb.redo) tb.redo(); tb.setLayout(S.settings.tab); { const bt = busTab(), cl = document.body.classList; cl.toggle('btab', bt); cl.toggle('mt-hang', bt && tb.mount === 'hang'); cl.toggle('mt-tall', bt && tb.mount === 'tall'); } tabExtra(td, tb.lay, P); G.td = td; tb.draw(td); if (tb.lay.l !== 'around') tb.left(td);
  }
  if (P.obj.tablet && !P.onFoot && P.obj.tablet.lay.l === 'around' && G.frame % (Q === 'low' ? 5 : 3) === 2 && G.td) { G.td.around = aroundData(P); P.obj.tablet.left(G.td); }
  W.refY = P.onFoot ? undefined : P.y; sim.py = P.y; // 여러 층 고가에서 지금 높이 기준
  // 자율주행 중에는 지금 따라가는 길이 내가 서 있는 층: 본선과 갈라지는 연결로가 한동안 겹쳐 있는 곳에서, 옆 연결로의 높이를 타고 올라가
  //  그 연결로 난간을 시속 60km로 들이받았어요 (22번 동림나들목 — 본선 끝차로가 연결로와 겹침)
  { let pe = null;
    if (!P.onFoot && autod.on && autod.link) {
      const L0 = autod.link; pe = L0.edge;
      if ((sim.x - L0.from.x) * L0.dir.x + (sim.z - L0.from.z) * L0.dir.z > L0.len) { // 그 길 끝을 지났으면 다음에 갈 길
        const rl = nav && nav.active && nav.route ? nav.route.links : G.mission && G.mission.route ? G.mission.route.links : null, i = rl ? rl.indexOf(L0) : -1;
        if (i >= 0 && rl[i + 1]) pe = rl[i + 1].edge;
      }
    }
    W.prefE = pe; }
  if (S.settings.realTime !== false && !G.demo && !G.stage && !G.shiftHour) { const d = new Date(); env.hour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; } // 기본: 지금 실제 시각
  else env.hour = (env.hour + (dt * S.settings.timeSpeed) / 3600) % 24;
  S.world.hour = env.hour;
  G.sigT -= dt; if (G.sigT <= 0) { G.sigT = 0.2; updateSignals(G.simT); updateRegionSignals(G.simT); }

  // ---- 조작 ----
  const camName = CAMS[G.camMode][0];
  try { rainGlass(dt, camName); } catch (e) { /* 무시 */ }
  const control = !P.onFoot && camName !== 'free' && !G.photo;
  // 🎮 게임패드 · 레이싱 휠: 핸들은 화면 핸들과 같은 자리(G.wheelSteer)로, 페달은 화면 페달과 같은 자리(밟은 깊이)로 넣어요
  { const pd = padIn.poll(dt, PAD_API);
    if (pd.on) {
      if (pd.held) G.steerSrc = 'pad'; else if (G.wheelHeld && !G.padHeld) G.steerSrc = 'touch'; // 마지막으로 잡은 쪽(진짜 핸들 · 화면 핸들)을 따라요
      if (control && G.steerSrc === 'pad' && (pd.held || !autod.on)) G.wheelSteer = pd.steer;
      G.padSteer = true;
      if (pd.held) G.wheelHeld = true; else if (G.padHeld) G.wheelHeld = false; G.padHeld = pd.held;
      G.padDirect = pd.kind === 'wheel' && !pd.need; // 진짜 핸들 · 페달: 돌린 만큼 바로, 브레이크를 밟고 있어도 저절로 후진하지 않아요
      G.pedalAmt = G.pedalAmt || {};
      // 걸어 다닐 때: 스틱 · 핸들 = 왼쪽 · 오른쪽, 가속 = 앞으로, 브레이크 = 뒤로 / 운전할 때: 페달을 밟은 깊이 그대로
      const pw = P.onFoot
        ? { KeyW: pd.gas > 0.2 || pd.ly > 0.35 ? 1 : 0, KeyS: pd.brake > 0.2 || pd.ly < -0.35 ? 1 : 0, KeyA: pd.steer > 0.3 ? 1 : 0, KeyD: pd.steer < -0.3 ? 1 : 0, Clutch: 0 }
        : { KeyW: pd.gas > 0.03 ? pd.gas : 0, KeyS: pd.brake > 0.03 ? pd.brake : 0, Clutch: pd.clutch > 0.05 ? pd.clutch : 0, KeyA: 0, KeyD: 0 };
      for (const k in pw) {
        const v = pw[k];
        if (v > 0) { G.touch[k] = true; G.pedalAmt[k] = Math.max(0.04, v); (G.padPed = G.padPed || {})[k] = true; }
        else if (G.padPed && G.padPed[k]) { G.padPed[k] = false; G.touch[k] = false; G.pedalAmt[k] = 1; }
      }
      // 기어봉(H 모양): 봉을 움직인 순간 차의 기어를 그 자리로 (그 뒤에 패들 · 화면 단추로 바꾼 것은 그대로 둬요)
      if (pd.gear !== null && !P.onFoot && control) {
        if (G.padSim !== P.sim) { G.padSim = P.sim; G.padLv = undefined; G.padLeverWarn = false; } // 차가 바뀌면 봉 자리부터 다시 맞춰요
        if (pd.gear !== G.padLv) { G.padLv = pd.gear; G.padPend = pd.gear; G.padGearTry = null; G.padGearT = 0; G.padLeverWarn = false; }
        if (G.padPend !== null && G.padPend !== undefined) {
          const want = G.padPend;
          if (P.sim.manual) {
            if (P.sim.mg === want) G.padPend = null;
            else if (want === 0) { P.sim.shift(0, 0); mShiftUI(); G.padPend = null; } // 중립으로 빼는 것은 언제나
            else {
              const clOk = autod.on || !pd.hasClutch || (G.clutch || 0) >= 0.6, tk = want + ':' + (clOk ? 1 : 0);
              if (G.padGearTry !== tk) { G.padGearTry = tk; G.padGearT = 0; mShift(0, want, !pd.hasClutch); } // 넣는 순간 · 클러치를 밟는 순간에 한 번
              else if (clOk && (G.padGearT += dt) > 1) { G.padGearT = 0; if (P.sim.shift(0, want) === 'ok') { audio.thunk(0, 0.25); mShiftUI(); } } // 속도가 맞아지면 조용히 다시
            }
          } else if (want === -1) {
            // 자동 변속 차: 후진 자리 = R, 앞으로 가는 자리 = D (가운데로 빼는 것은 그대로) — 아직 굴러가는 중이면 멈춘 뒤에 들어가요
            if (P.gearMode === 'R') G.padPend = null; else if (P.sim.vl <= 1) { setGear('R'); G.padPend = null; } else if (!G.padLeverWarn) { G.padLeverWarn = true; toast('먼저 차를 멈추면 후진(R)이 들어가요', 'warn', 1500); }
          } else if (want >= 1) {
            if (P.gearMode === 'auto' || P.gearMode === 'D') G.padPend = null; else if (P.sim.vl >= -1) { setGear('D'); G.padPend = null; } else if (!G.padLeverWarn) { G.padLeverWarn = true; toast('먼저 차를 멈추면 주행(D)이 들어가요', 'warn', 1500); }
          } else G.padPend = null;
        }
      }
      // 클러치 페달이 없는 컨트롤러로 수동 변속 차를 몰 때: 반자동처럼, 거의 멈추면 알아서 1단으로 (높은 단에서 시동이 꺼지지 않게)
      if (P.sim.manual && !pd.hasClutch && !P.onFoot && !autod.on && P.sim.mg >= 2 && Math.abs(P.sim.vl) * 3.6 < P.sim.mTop[1] * 0.35 && G.thrIn < 0.3) { if (P.sim.shift(0, 1) === 'ok') mShiftUI(); }
      // 부딪히거나 덜컹할 때 떨림
      if ((G.shake || 0) > (G.padShake || 0) + 0.15) padIn.rumble(Math.min(1, 0.35 + G.shake * 0.6), 120 + Math.min(260, G.shake * 220));
      G.padShake = G.shake || 0;
    } else if (G.padSteer) { G.padSteer = false; G.padDirect = false; if (G.steerSrc === 'pad') G.steerSrc = ''; if (G.padHeld) { G.padHeld = false; G.wheelHeld = false; } for (const k of Object.keys(G.padPed || {})) if (G.padPed[k]) { G.padPed[k] = false; G.touch[k] = false; G.pedalAmt[k] = 1; } }
  }
  const tl = control && key('KeyA', 'ArrowLeft'), tr = control && key('KeyD', 'ArrowRight');
  let steerT = (tl ? 1 : 0) - (tr ? 1 : 0);
  if (control && G.wheelSteer && !tl && !tr) steerT = G.wheelSteer;
  // ---- 운전 보조 (SCC · 자율주행) ----
  const uThr = control && key('KeyW', 'ArrowUp'), uBrk = control && key('KeyS', 'ArrowDown');
  let ad = null;
  if (autod.on) {
    // 카메라를 자유 카메라로 바꿔도 자율주행은 계속 (걷기 · 주차 · 시동 끔 · 기어 바꿈일 때만 꺼져요)
    if (P.onFoot || P.park || !P.engine || (P.gearMode !== 'auto' && P.gearMode !== 'D')) { autod.off(); toast('운전 보조가 꺼졌어요', 'info', 1400); }
    else if (uBrk && autod.mode === 2 && S.settings.ad && S.settings.ad.brk === 'hold') { G.adHold = 1.2; if (sim.vl < 0.5) ad = { throttle: 0, brake: 0, steer: null, hold: true }; } // 밟는 동안만 내가 세우고, 떼면 이어서 (멈춘 뒤엔 뒤로 가지 않게 잡아 둠)
    else if (G.adHold > 0) { G.adHold -= dt; if (sim.vl < 0.4) ad = { throttle: 0, brake: 0, steer: null, hold: true }; }
    else if (uBrk) { autod.off(); toast('🦶 브레이크를 밟아 운전 보조가 꺼졌어요', 'info', 1600); }
    else {
      { const o = S.settings.ad || {}; autod.style = o.style || 'std'; autod.ofs = +o.ofs || 0; autod.pass = o.pass !== false; if (o.gap !== undefined && autod.gapSet !== o.gap) autod.gapSet = autod.gapI = o.gap; }
      ad = autod.update(dt, { home: G.mission && G.mission.home && G.mission.home.yard, predict: (a, t, out) => traffic.predict(a, t, out), sim, P, cars: traffic.cars, agents: mp.agents().concat(hazards.obstacles, (G.mission && G.mission.obst) || []), peds: traffic.peds, nav, simT: G.simT, isBus: P.spec.type === 'bus', hz: hazards });
      if (ad && ad.homeMiss) { // 끝차로를 못 타서 차고지 입구를 지나침: 입구 앞 끝차로로 돌아와서 들어가요
        const Y = G.mission.home.yard, L = Y.L, q = lanePos(L, L.n - 1, Math.max((L.s0 || 0) + 1, Y.gateS - 34)); placePlayer(q.x, q.z, L.heading, sim.level); sim.vl = 0;
        for (const a of traffic.cars) if (a.active && Math.hypot(a.x - q.x, a.z - q.z) < P.len) a.ghost = a.pass = 9;
        toast('🅿️ 차고지 입구를 지나쳐서 입구 앞으로 돌아왔어요', 'info', 2400);
      }
      if (ad && ad.lost) { toast(ad.lost, ad.done ? 'good' : 'warn', 2500); ad = null; }
      else if (ad && ad.steer !== null && !tl && !tr && !G.wheelHeld) steerT = ad.steer;
      if (globalThis.__adDbg) autod.b0 = ad ? +ad.brake.toFixed(2) : -1;
      if (ad && autod.mode === 2) { busAutoStop(ad, P, sim); unstick(dt, P, sim); }
      if (ad && ad.blink !== undefined && autod.mode === 2 && !P.hazard) { if (ad.blink) { P.blink = ad.blink; G.autoBlink = true; } else if (G.autoBlink) { P.blink = 0; G.autoBlink = false; } }
    }
  }
  // 🧒 쉬운 운전: 차로 유지 보조 (방향키를 놓으면 지금 차로 가운데로 부드럽게)
  G.lka = false;
  if (S.settings.easy && control && !ad && !P.onFoot && !tl && !tr && !G.wheelHeld && Math.abs(G.wheelSteer || 0) < 0.05 && sim.vl > 3) {
    const r = roadInfoAt(sim.x, sim.z, sim.level === 'hwy' ? 'hwy' : 'surface');
    const L = r && r.link;
    if (L && Number.isFinite(r.s) && Math.abs(angDiff(L.heading, sim.heading)) < 0.6 && r.s < (L.s1 ?? L.len) - 6) {
      const ln = clamp(Number.isFinite(r.lane) ? r.lane : L.n - 1, 0, L.n - 1);
      const tp = lanePos(L, ln, Math.min((L.s1 ?? L.len) - 1, r.s + 6 + sim.vl * 0.7));
      const err = angDiff(sim.heading, Math.atan2(tp.x - sim.x, tp.z - sim.z));
      const ld = Math.max(5, Math.hypot(tp.x - sim.x, tp.z - sim.z));
      const lim = sim.maxSteer / (1 + (sim.vl / sim.v0) ** 2);
      steerT = clamp(Math.atan((2 * sim.wb * Math.sin(err)) / ld) / Math.max(0.02, lim), -0.5, 0.5);
      G.lka = true;
    }
  }
  // 🛞 긴급 조향 중: 핸들을 대신 돌려 옆으로 비켜 가고, 다 비키면 바로 돌려줘요. 반대로 꺾으면 언제든 취소
  let esaNow = false;
  if (G.esa) {
    const e = G.esa, r = evadeSteer(sim, e); e.t += dt;
    e.opp = Math.abs(steerT) > 0.55 && Math.sign(steerT) !== e.side && !e.back ? e.opp + dt : 0;
    const stop = P.onFoot || ad || sim.vl < 1.5 || r.end || e.t > 4.5 || e.opp > 0.35 || (G.impS || 0) > 1.2;
    if (e.cross && !e.back && r.done && r.s - e.s0 > e.gap + P.len + 7) { const o0 = e.oT; Object.assign(e, { back: true, o0, oT: e.oOwn, s0: r.s, t: 0 }); r.done = false; } // 중앙선을 넘었으면 지나간 뒤 원래 차로로
    if (stop || (r.done && (!e.cross || e.back))) { G.esa = null; G.esaCool = G.simT + 2.5; if (!stop) toast('✅ 잘 피했어요 — 핸들을 돌려드릴게요', 'good', 1400); }
    else { steerT = r.steer; esaNow = true; }
  } else if (!P.onFoot && !ad && P.spec.type !== 'bus' && S.settings.esa !== false && hasOpt(P.own, 'esa') && sim.vl > 5.5) {
    // 옆 차 쪽으로 붙으면 살짝 반대로 밀어 줘요 (후측방 충돌 방지)
    if (G.frame % 4 === 0) {
      G.sideHold = 0; const L = G.road && G.road.link, drift = L ? sim.vl * Math.sin(angDiff(L.heading, sim.heading)) : 0; // + 왼쪽으로 흐르는 중
      if (L && Math.abs(drift) > 0.3 && Math.abs(angDiff(L.heading, sim.heading)) < 0.35) { const sd = drift > 0 ? 1 : -1, w = watchSide(sim, P, traffic.cars, sd); if (w && w.d < 0.5 && w.lat < 1.1 && w.lat / Math.abs(drift) < 1) { G.sideHold = sd; if ((G.sideToast || 0) < G.simT) { G.sideToast = G.simT + 4; toast('🛞 옆 차와 부딪힐 뻔했어요 — 핸들을 살짝 돌렸어요', 'warn', 1700); audio.tone(1760, 0.09, 'square', 0.07); } } }
    }
    if (G.sideHold) { const L = G.road && G.road.link, err = L ? angDiff(sim.heading, L.heading - G.sideHold * 0.03) : 0; steerT = clamp(err * 2.2, -0.45, 0.45); esaNow = true; }
  }
  if (!control) G.wheelSteer = 0;
  const sr = esaNow ? 8 : G.padDirect && G.steerSrc === 'pad' && !(ad && ad.steer !== null && !G.wheelHeld) ? 14 : steerT === 0 ? 5 : Math.sign(steerT) !== Math.sign(G.steerIn) ? 6 : (P.spec.type === 'bus' ? 2.2 : 3.2); // 진짜 핸들은 돌린 만큼 바로 따라가요
  G.steerIn += clamp(steerT - G.steerIn, -sr * dt, sr * dt);
  if (G.wheelSteer && !G.wheelHeld) G.wheelSteer *= 1 - Math.min(1, dt * 2.5);
  $('#wheelpad svg') && ($('#wheelpad svg').style.transform = `rotate(${-G.steerIn * 540}deg)`); // 끝에서 끝까지 3바퀴
  const pa = G.pedalAmt || {};
  let thrT = uThr ? (G.touch.KeyW && !G.keys.KeyW && !G.keys.ArrowUp ? pa.KeyW ?? 1 : 1) : 0, brkT = uBrk ? (G.touch.KeyS && !G.keys.KeyS && !G.keys.ArrowDown ? pa.KeyS ?? 1 : 1) : 0;
  if (ad && !uThr) { thrT = ad.throttle; brkT = ad.brake; }
  // ⌨️ 키보드 페달 (터치 · 게임패드 · 진짜 페달은 깊이를 조절할 수 있으니 그대로)
  if (control && !P.onFoot && !ad) {
    const kbW = uThr && (G.keys.KeyW || G.keys.ArrowUp), kbS = uBrk && (G.keys.KeyS || G.keys.ArrowDown), soft = !sim.manual && !!G.keys.ShiftLeft;
    if (kbW || kbS) { G.kbUsed = true; G.kbT = G.simT; }
    G.kbWt = kbW ? (G.kbWt || 0) + dt : 0;
    kbLimit(dt);
    if (kbW && P.spec.type === 'bus') {
      // 버스: 출발은 부드럽게 (손님이 휘청이지 않을 만큼만) — 누르고 있으면 점점 깊이, 속도가 붙으면 끝까지 밟아요
      const aFull = Math.min(9.81 * 0.85 * sim.gripBase, sim.power / Math.max(Math.abs(sim.vl), 2.2) / sim.mass) * powerMul(P.own);
      thrT = Math.min(thrT, clamp(0.3 + 0.25 * G.kbWt + sim.kmh / 40, 0.3, clamp(3.1 / Math.max(aFull, 0.1), 0.3, 1)));
    }
    if (kbW && soft) thrT = Math.min(thrT, 0.36); // Shift + W: 살살
    if (kbS && soft && sim.vl > 0.4) brkT = Math.min(brkT, 0.36); // Shift + S: 살살 브레이크
    const tell = (t) => { if ((S.settings.kbHint || 0) < 4) { S.settings.kbHint = (S.settings.kbHint || 0) + 1; saveSoon(); toast(t, 'info', 7000); } };
    if (kbW && kbKeepOn() && (P.gearMode === 'auto' || P.gearMode === 'D') && sim.gear !== 'R') {
      // 속도 지킴: 정한 속도 가까이에서 발을 살살 떼고, 넘으면(내리막 · 제한속도가 낮아진 곳) 살짝 잡아 줘요
      const e = kbKeepTarget() - sim.kmh; // 모자란 속도 (km/h)
      G.kbI = e > 6 ? 0 : clamp((G.kbI || 0) + e * dt * (e < 0 ? 0.2 : 0.07), 0, 0.6); // 오르막에서도 딱 그 속도가 되게 조금씩 더 밟아요
      thrT = Math.min(thrT, clamp(e / 6 + G.kbI, 0, 1));
      if (e < -4) brkT = Math.max(brkT, Math.min(0.32, (-e - 4) / 22));
      if (e < 4 && !G.kbTold) { G.kbTold = true; tell('⌨️ <b>속도 지킴</b>: W를 계속 눌러도 제한속도까지만 가요 · <b>−/+</b> 더 느리게 · 빠르게 · <b>6</b> 끄기 · <b>Shift+W</b> 살살 밟기'); }
    } else {
      G.kbI = 0;
      // 속도 지킴을 꺼 둔 채 키보드로 너무 빨라지면 천천히 가는 법을 알려 줘요 (처음 몇 번만)
      if (kbW && !soft && !G.kbTold && G.road && G.road.limit && sim.kmh > G.road.limit + 12) { G.kbTold = true; tell('⌨️ 키보드로 천천히 가기: <b>6</b>번 = 속도 지킴 (W를 계속 눌러도 제한속도까지만) · <b>−/+</b> = 더 느리게 · 빠르게 · <b>Shift+W</b> = 살살 밟기'); }
    }
  }
  if (G.esa) { thrT = 0; brkT = Math.max(brkT, 0.22); }
  // 🛡️ 충돌방지 (자율주행이 아니어도 늘): 지금 가는 방향에 차 · 사람이 있으면 먼저 경고, 부딪히기 직전이면 자동으로 급브레이크
  //    설정(🚀 판)에서 끌 수 있어요. 쉬운 운전 모드는 더 일찍 잡아 줘요
  let aebNow = false;
  const esaOpt = P.spec.type !== 'bus' && S.settings.esa !== false && hasOpt(P.own, 'esa');
  if (!P.onFoot && !ad && (S.settings.aeb !== false || esaOpt) && sim.vl > 1.5 && P.gearMode !== 'R') {
    const lv = { late: 0.8, std: 0.62, early: 0.46 }[S.settings.aebLv] || 0.62;
    if (G.frame % 2 === 0 || !G.fwd) {
      // 핸들을 잠깐 흔들어도 옆 차로 · 인도의 사람에 반응하지 않게: 도는 정도는 부드럽게 재고, 길을 따라가는 길과 함께 확인
      G.yrF = lerp(G.yrF || 0, sim.yawRate || 0, 0.35);
      const reach = P.len / 2 + 10 + sim.vl * 3.2, pred = { link: G.road && G.road.link, pred: (a, t, out) => traffic.predict(a, t, out) };
      G.fwd = manualThreat(sim, P, arcPath(sim, P, reach, G.yrF), manualPath(sim, G.road, reach), traffic.cars.concat(mp.active ? mp.agents() : [], hazards.obstacles, (G.mission && G.mission.obst) || []), traffic.peds, pred);
      const nd = needDecel(sim.vl, G.fwd.gap, G.fwd.v, 1.0); G.fwdN = nd > (sim.brakeDecel || 7) * 0.4 ? (G.fwdN || 0) + 1 : 0; // 두 번 이어서 보여야 진짜
    }
    const sc = G.fwd, cap = (sim.brakeDecel || 7) * Math.min(1.5, globalThis.__brakeMul || 1), need = needDecel(sim.vl, sc.gap, sc.v, 1.0);
    const easy = !!S.settings.easy, trig = cap * (easy ? Math.min(0.4, lv) : lv), warnAt = trig * 0.7;
    aebNow = (need > trig && G.fwdN >= 2) || (G.aebOn && need > cap * 0.2 && sim.vl > 0.8);
    // 🛞 긴급 조향 (옵션): 세게 부딪힐 상황인데 옆이 비어 있으면, 멈추는 대신 핸들을 꺾어 비켜 가요
    if (esaOpt && !G.esa && !G.aebOn && need > trig * 0.92 && sim.vl - sc.v > 7 && Math.abs(G.steerIn) < 0.5 && (G.esaCool || 0) < G.simT) {
      const list = mp.active ? traffic.cars.concat(mp.agents()) : traffic.cars, ob = list.concat(hazards.obstacles, (G.mission && G.mission.obst) || []);
      const e = evadePlan(sim, P, G.road && G.road.link ? roadInfoAt(sim.x, sim.z, sim.level === 'hwy' ? 'hwy' : 'surface') : null, ob, traffic.peds, sc, lanePos, (sd) => { const w = watchSide(sim, P, list, sd); return !!w && (w.d < 5 || w.ttc < 2.4); });
      if (e) { G.esa = { ...e, t: 0, gap: sc.gap, kind: sc.kind, opp: 0 }; try { audio.tone(1500, 0.09, 'square', 0.07); audio.tone(2000, 0.12, 'square', 0.07, 0.11); } catch (er) { /* 무시 */ } toast(`🛞 긴급 조향! ${e.side > 0 ? '왼쪽' : '오른쪽'}으로 피해요`, 'warn', 1800); }
    }
    if (G.esa || S.settings.aeb === false) aebNow = false;
    const warn = !aebNow && need > warnAt && G.fwdN >= 2 && sim.vl > 4;
    if (warn && !G.fcw && G.simT - (G.fcwAt || -9) > 4) { G.fcwAt = G.simT; toast(sc.kind === 'ped' ? '⚠️ 앞에 사람!' : '⚠️ 앞차 조심!', 'bad', 1400); }
    if (warn || aebNow) { G.fcwT = (G.fcwT || 0) - dt * 3; if (G.fcwT <= 0) { G.fcwT = 0.25; try { audio.tone(2200, 0.08, 'square', 0.05); } catch (e) { /* 무시 */ } } }
    if (warn !== !!G.fcw) { G.fcw = warn; document.body.classList.toggle('fcw', warn); }
    if (aebNow) {
      thrT = 0; brkT = 1; G.thrIn = 0; G.brkIn = Math.max(G.brkIn, 0.85);
      if (!G.aebOn && G.simT - (G.aebT || -9) > 3) { G.aebT = G.simT; toast(sc.kind === 'ped' ? '🛑 자동 긴급 제동 — 사람이 있어요!' : '🛑 자동 긴급 제동! 앞을 잘 보세요', 'warn', 1600); }
    }
  } else if (G.fcw) { G.fcw = false; document.body.classList.remove('fcw'); }
  G.aebOn = aebNow;
  // 🧒 쉬운 운전 모드: 최고 60km/h(버스 50)
  if (S.settings.easy && !P.onFoot && sim.kmh > (P.spec.type === 'bus' ? 50 : 60)) thrT = 0;
  G.thrIn += clamp(thrT - G.thrIn, -4 * dt, (P.spec.type === 'bus' ? 1.6 : 3) * dt);
  G.brkIn += clamp(brkT - G.brkIn, -6 * dt, 4 * dt);
  // ⏱️ 공회전 제한: 버스가 시동 켠 채로 오래 서 있으면 경고 (정류장 정차 중은 빼고)
  if (P.spec.type === 'bus' && !P.spec.ev && P.engine && !P.onFoot && sim.kmh < 0.5 && !(G.mission && G.mission.state === 'stopped')) {
    G.idleT = (G.idleT || 0) + dt;
    if (G.idleT > 150 && !G.idleWarn) { G.idleWarn = true; toast('⏱️ 공회전 제한 — 오래 서 있을 땐 시동을 꺼 주세요 (I) · 매연과 기름이 아까워요', 'warn', 4000); }
  } else { G.idleT = 0; G.idleWarn = false; }
  // 🦶 클러치: 누르면 바로 끊기고, 떼면 살살 붙어요 (패드는 손가락을 위로 밀수록 깊게 · 반클러치 가능)
  { const want = P.sim.manual && !P.onFoot ? (key('ShiftLeft') ? 1 : G.touch.Clutch ? (G.pedalAmt && G.pedalAmt.Clutch) || 1 : 0) : 0;
    G.clutch = want > (G.clutch || 0) ? want : Math.max(want, (G.clutch || 0) - dt * 1.4); }
  if (P.sim.stalled) { P.sim.stalled = false; P.engine = false; audio.burst(0.4, 120, 'lowpass', 0.5); toast('💥 털털… 시동 꺼짐(엔진 스톨)! 높은 단에서 너무 느려요 — 클러치 밟고 N → 시동(I) → 1단으로 출발', 'warn', 4500); }
  if (G.airT > 0) { G.airT -= dt; if (G.airT <= 0) toast('✅ 공기압 정상 — 출발해도 돼요', 'good', 1400); }
  const handbrake = (control && key('Space')) || !control || P.park || !!(ad && ad.hold && !uThr) || G.airT > 0;
  const noFuel = P.own.fuel <= 0;

  if (audio.hornOn || performance.now() - (audio.hornAt || -1e9) < 250) { const n = traffic.honk(P, sim); if (n && (G.honkToast || -9) < G.simT) { G.honkToast = G.simT + 8; toast('📯 빵빵! 앞차가 알아듣고 움직여요', 'info', 1300); } }
  // ---- 물리 ----
  let impact = 0;
  if (!P.onFoot) {
    const n = Math.ceil(dt / 0.0125);
    for (let i = 0; i < n; i++) impact = Math.max(impact, sim.step(dt / n, { throttle: G.thrIn * powerMul(P.own), brake: G.brkIn, steer: G.steerIn, hand: !ad && !esaNow && !G.lka, handbrake, gearMode: P.gearMode, noRev: !!G.padDirect, engineOff: !P.engine, autoShift: autod.on, clutch: autod.on ? 0 : G.clutch || 0, nitro: key('ShiftRight', 'Nitro'), retarder: P.engine && !autod.on ? P.retarder || 0 : 0 }, { grip: env.grip, noFuel }));
    G.impS = impact; // (시험 기록용) 벽 · 연석 등 고정물과 부딪힌 세기
    // AI 차량과 충돌
    for (const a of traffic.cars) {
      if (a.pass > 0) continue; // 서로 막혀 있다가 비켜 지나가는 차
      if (!a.active || Math.abs((a.y || 0) - (P.y || 0)) > 2.6) continue; // 지하차도 위 · 고가 아래로 지나가는 차와는 부딪히지 않아요
      const d = Math.hypot(a.x - sim.x, a.z - sim.z);
      if (d > (a.len + P.len) / 2 + 3) continue;
      const k = Math.max(2, Math.round(a.len / a.wid)), still = Math.abs(sim.vl) < 0.4; // 내가 서 있으면 다가온 차가 서야지, 내 차가 옆으로 밀려나면 안 돼요
      if (a.om || (a.ghost > 0 && (Math.abs(sim.vl) < 3 || (a.x - sim.x) * Math.sin(sim.heading) + (a.z - sim.z) * Math.cos(sim.heading) < P.len * 0.25))) continue; // 막혀서 비켜 지나가는 차 (서로 꼼짝 못 하지 않게) — 내 옆 · 뒤에 겹쳐 있는 동안은 달리는 중이라도 부딪힌 것으로 치지 않아요 (내가 앞머리로 가서 받을 때만)
      for (let i = 0; i < k; i++) {
        const off = -a.len / 2 + a.wid / 2 + ((a.len - a.wid) * i) / (k - 1);
        if (still) { if (sim.touches(a.x + a.fx * off, a.z + a.fz * off, a.wid / 2)) a.v = 0; continue; }
        const qx = a.x + a.fx * off, qz = a.z + a.fz * off, ct = sim.contact(qx, qz, a.wid / 2); if (!ct) continue;
        const va = a.v * (a.fx * ct.nx + a.fz * ct.nz); // 그 차가 나에게 다가오는 빠르기
        if (va > ct.vn + 0.1 || ct.vn < 0.25) { a.v = 0; a.hitT = (a.hitT || 0) + dt; if (a.hitT > 1.2) { a.ghost = a.pass = 3; a.hitT = 0; } break; } // 그 차가 와서 닿은 것: 내 차는 안 밀리고, 그 차가 서요
        if (autod.on && a.v < 0.5 && Math.abs(sim.vl) < 5.5 && ((a.link && a.link.edge.kind === 'alley') || Math.abs(ct.nx * Math.cos(sim.heading) - ct.nz * Math.sin(sim.heading)) > 0.72)) { a.ghost = a.pass = 2.5; break; } // 자율주행이 천천히 돌다가 선 차 옆구리를 스칠 때: 툭 치지 않고 비켜 지나가요
        if (autod.on && Math.abs(sim.vl) < 5.5 && Math.abs(sim.yawRate || 0) > 0.1 && (qx - sim.x) * Math.sin(sim.heading) + (qz - sim.z) * Math.cos(sim.heading) < -1.2) { a.ghost = a.pass = 2; break; } // 자율주행이 모퉁이를 도는 동안 버스 꽁무니가 바깥으로 살짝 나가 옆 차로 차에 닿는 것: 받은 것으로 치지 않고 비켜 지나가요
        // 겹쳐 있어도 그 차가 나보다 빨리 멀어지는 중이면 부딪힌 게 아니에요
        //  (막힌 줄을 풀려고 비켜 지나가던 차가 달리는 내 버스를 뒤에서 뚫고 앞으로 나갈 때, 내가 그 차를 내 속도 그대로 들이받은 것으로 쳤어요 — 세기 6)
        const close = ct.vn + va; if (close < 0.3) continue;
        const imp = sim.pushFrom(qx, qz, a.wid / 2); // 내가 가서 부딪힌 것
        if (imp > 0) { if (globalThis.__impLog && Math.min(imp, close) > impact) G.hitCarDbg = { kind: a.kind, x: +a.x.toFixed(1), z: +a.z.toFixed(1), v: +a.v.toFixed(1), fx: +a.fx.toFixed(2), fz: +a.fz.toFixed(2), L: a.link && a.link.id, lane: a.lane, turn: a.turn, s: a.s && +a.s.toFixed(1), off: a.off && +a.off.toFixed(2), arS: a.arS, lc: a.lc, nx: +ct.nx.toFixed(2), nz: +ct.nz.toFixed(2), vn: +ct.vn.toFixed(1), va: +va.toFixed(1), cross: !!a.cross, st: a.st || a.state }; impact = Math.max(impact, Math.min(imp, close)); a.v = 0; } // 세기는 서로 다가가던 빠르기만큼 (같은 쪽으로 달리던 앞차를 살짝 받은 것은 약하게)
      }
    }
    if (mp.active) for (const a of mp.agents()) {
      if (Math.hypot(a.x - sim.x, a.z - sim.z) > (a.len + P.len) / 2 + 3 || (a.y !== undefined && Math.abs(a.y - (P.y || 0)) > 2.6)) continue;
      const k = Math.max(2, Math.round(a.len / a.wid));
      for (let i = 0; i < k; i++) { const off = -a.len / 2 + a.wid / 2 + ((a.len - a.wid) * i) / (k - 1); impact = Math.max(impact, sim.pushFrom(a.x + a.fx * off, a.z + a.fz * off, a.wid / 2)); }
    }
    if (Math.abs(P.y || 0) < 3) impact = Math.max(impact, train.collide(sim));
  } else {
    if (transit) transit.update(dt);
    const tp = transit && transit.pos();
    if (tp) { P.px = tp.x; P.pz = tp.z; } else if (!(transit && transit.riding)) updateFoot(dt);
  }
  // 층 / 경사로
  if (!P.onFoot) {
    const lv = levelAt(sim.x, sim.z, sim.level);
    sim.level = lv.level;
    if (P.spec.type === 'bus' && lv.ramp !== undefined && !G.rampWarn) { G.rampWarn = true; toast('🚫 높이제한 2.3m — 버스는 지하주차장에 들어갈 수 없어요', 'warn'); }
    if (lv.ramp === undefined) G.rampWarn = false;
  }
  // 열차 / 건널목
  train.update(dt, { x: sim.x, z: sim.z });
  audio.trainRumble(train.near * Math.min(1, train.v / 10 + 0.15));
  let nearCross = null;
  for (const c of W.crossings) if (W.crossDown[c.id] && Math.hypot(c.x - sim.x, c.z - sim.z) < 150) nearCross = c;
  if (nearCross && !G.crossWaited && sim.kmh < 1 && Math.hypot(nearCross.x - sim.x, nearCross.z - sim.z) < 40) { G.crossWaited = true; quest('cross', 1); toast('👍 잘했어요! 열차가 지나갈 때까지 기다려요', 'good', 2500); }
  if (!nearCross) G.crossWaited = false;
  if (nearCross && G.frame % 22 === 0) audio.crossingBell(Math.max(0.2, 1 - Math.hypot(nearCross.x - sim.x, nearCross.z - sim.z) / 150));
  // 철도 선을 넘었는지 (건널목 근처, 차단기 내려감)
  for (const c of W.crossings) {
    if (Math.hypot(c.x - sim.x, c.z - sim.z) > 20) continue;
    const side = (sim.x - c.x) * -c.dir.z + (sim.z - c.z) * c.dir.x;
    const key = 'cs' + c.id;
    if (!P.onFoot && G[key] !== undefined && G[key] * side < 0 && W.crossDown[c.id]) {
      G.mission?.onEvent?.('crossing');
      if (G.mission && !(G.mission instanceof FreeMission)) fine(500000, '🚂 차단기가 내려간 건널목을 건너면 아주 위험해요!');
      else toast('🚂 위험! 차단기가 내려가면 기차가 지나갈 때까지 기다려요', 'bad');
    }
    G[key] = side;
  }
  if (impact > 0.6 && globalThis.__impLog) globalThis.__impLog.push({ k: sim.lastHit, h: +sim.heading.toFixed(2), kmh: Math.round(sim.kmh), t: +G.simT.toFixed(1), x: Math.round(sim.x), z: Math.round(sim.z), imp: +impact.toFixed(1), what: G.impS >= impact ? 'wall' : 'car', car: G.impS >= impact ? null : G.hitCarDbg, hd: +sim.heading.toFixed(2), dbg: autod.dbg, lead: autod.lead && [autod.lead.kind, +autod.lead.gap.toFixed(1)], kmh: Math.round(sim.kmh), ad: autod.mode, st: autod.status, road: G.road && G.road.edge ? G.road.edge.name : null }); // 시험용 기록
  G.impactCool -= dt;
  if (impact > 1.2 && G.impactCool <= 0) {
    G.impactCool = 1.2;
    audio.crash(impact);
    G.shake = Math.min(1, impact / 8);
    addDamage(P, S.settings.easy || G.demo ? impact * 0.3 : impact, toast);
    if (G.mission && G.mission.onImpact) G.mission.onImpact(impact);
    else if (G.mission && !(G.mission instanceof FreeMission) && impact > 3) fine(100000, '충돌! 안전 운전하세요', '💥 부딪힘');
    else if (impact > 3) toast('💥 쿵! 조심하세요', 'warn', 1500);
  }

  // ---- 연료 ----
  if (!P.onFoot) {
    const eco = { hev: 0.55, phev: 0.4, diesel: 0.8 }[trimKind(P.spec, P.own.trim)] || 1; // 하이브리드·디젤은 연비가 좋아요
    const used = Math.abs(sim.vl) * dt * (0.25 + 0.75 * G.thrIn) * (100 / (P.spec.type === 'bus' ? 45000 : 60000)) * eco;
    if (!(S.gm && S.gm.fuel && isAdmin())) P.own.fuel = Math.max(0, P.own.fuel - used);
    addDirt(P, Math.abs(sim.vl) * dt, (env.w.rain || 0) + (env.weather === 'snow' ? 1 : 0));
    if (G.refuel) { G.refuel.t += dt; P.own.fuel = Math.min(100, P.own.fuel + dt * 35); if (P.own.fuel >= 100 || sim.kmh > 3) { G.refuel = null; toast('가득 찼어요! 👍', 'good', 1500); } }
  }

  // ---- 일일 퀘스트 거리 ----
  if (!P.onFoot) {
    G.qDist = (G.qDist || 0) + Math.abs(sim.vl) * dt;
    if (G.qDist >= 100) {
      G.qDist -= 100; quest('km', 0.1);
      if (env.nightF > 0.5) quest('night', 0.1);
      if (G.road && G.road.kind === 'highway') quest('hwy', 0.1);
    }
  }
  // ---- 표시등/장치 ----
  const blinkOn = (G.simT % 0.75) < 0.4;
  if ((P.blink || P.hazard) && blinkOn !== P.lastBlinkOn) audio.tick(blinkOn);
  P.lastBlinkOn = blinkOn;
  if (P.blink && !P.hazard) { P.blinkAcc += sim.yawRate * dt; if (Math.abs(P.blinkAcc) > 1.1 && Math.abs(G.steerIn) < 0.1) { P.blink = 0; } }
  { const rn = env && env.w ? env.w.rain || 0 : 0; if (!P.wiperManual && !P.onFoot) { const want = rn > 1.5 ? 3 : rn > 0 ? (Math.abs(sim.kmh) > 40 ? 2 : 1) : 0; if (want !== P.wiper && (G.wAutoT || 0) < G.simT) { P.wiper = want; G.wAutoT = G.simT + 3; } } } // 레인센서: 비 오면 와이퍼가 알아서
  if (P.wiper === 1) { // 간헐: 한 번 닦고 잠깐 쉬어요
    const before = Math.floor(P.wiperPh / (2 * Math.PI));
    if (!(G.wipeRest > 0)) P.wiperPh += dt * 3.2; else G.wipeRest -= dt;
    if (Math.floor(P.wiperPh / (2 * Math.PI)) > before) G.wipeRest = 2.2;
  } else if (P.wiper) P.wiperPh += dt * (P.wiper === 2 ? 3.2 : 5.5);
  else P.wiperPh = 0;
  // ---- 과속방지턱 · 포트홀 · 싱크홀 ----
  const hz = sim.level === 'hwy' ? null : hazards.check(sim.x, sim.z, sim.kmh);
  if (hz && P.bumpT <= 0 && !G.sinkT) {
    const kmh = Math.abs(sim.kmh);
    if (hz.kind === 'bump' && kmh > 8) {
      P.bumpT = 0.4; P.bumpAmp = clamp(kmh / 30, 0.4, 3); audio.bump();
      if (kmh > 30) { G.shake = Math.min(1.2, kmh / 50); sim.vl *= 0.86; toast(kmh > 45 ? '💥 덜컹! 과속방지턱을 너무 빨리 넘었어요' : '과속방지턱! 천천히 지나가세요', 'warn', 1500); }
      if (hz.school && kmh > 33) fine(40000, '어린이 보호구역 과속방지턱 과속 (30km/h)');
    } else if (hz.kind === 'pot' && kmh > 10) {
      P.bumpT = 0.4; P.bumpAmp = clamp(kmh / 40, 0.5, 2); audio.bump(); G.shake = Math.min(0.8, kmh / 70);
      if (kmh > 40) toast('🕳️ 포트홀! 덜컹', 'warn', 1200);
    } else if (hz.kind === 'sink') {
      G.sinkT = 2.2; G.sinkHole = hz.h; sim.vl = 0; G.shake = 1.6; audio.bump();
      autod.off();
      toast('🕳️ 싱크홀에 빠졌어요! 견인차를 불러요…', 'bad', 3000);
    }
  }
  if (G.sinkT) {
    G.sinkT -= dt; sim.vl = 0;
    if (G.sinkT <= 0) {
      const h = G.sinkHole; G.sinkT = 0;
      const bx = h.x - Math.sin(sim.heading) * (h.r + 9), bz = h.z - Math.cos(sim.heading) * (h.r + 9);
      placePlayer(bx, bz, sim.heading, 'surface');
      fine(300000, '싱크홀 견인 · 수리비');
    }
  }
  P.bumpT -= dt;
  syncPlayerModel(dt, blinkOn);

  // ---- 도로 정보 / 위반 ----
  G.roadT -= dt;
  if (G.roadT <= 0) {
    G.roadT = 0.12;
    const prev = G.road;
    G.road = roadInfoAt(sim.x, sim.z, sim.level === 'hwy' ? 'hwy' : 'surface');
    W.lastE = sim.level === 'hwy' && G.road ? G.road.edge : null; // 직접 운전할 때: 방금까지 달리던 고가 · 지하차도 길 (겹쳐 갈라지는 곳에서 층을 이어 가는 기준)
    checkViolations(prev, G.road);
    updateRoadHud();
  }
  // 톨게이트
  let tz = P.onFoot ? null : zoneAt(sim.x, sim.z, 'toll');
  if (tz && tz.y !== undefined && Math.abs(tz.y - P.y) > 3) tz = null;
  if (tz && !G.prevToll) payToll(tz.toll || { name: '톨게이트', kind: 'open', fee: 1100 });
  G.prevToll = tz;
  // 휴게소
  const rz = P.onFoot ? null : zoneAt(sim.x, sim.z, 'rest');
  if (rz && rz !== G.prevRest) toast(`🍜 <b>${rz.name}</b> · 주유소에서 기름을 넣을 수 있어요`, 'good', 2600);
  G.prevRest = rz;
  // 주행 수당 (어떤 모드든 1km마다)
  if (!P.onFoot) {
    G.payDist = (G.payDist || 0) + Math.abs(sim.vl || 0) * dt;
    if (G.payDist >= 1000) { G.payDist -= 1000; G.payKm = (G.payKm || 0) + 1; const got = addMoney(P.spec.type === 'bus' ? 30000 : 20000, null); if (G.payKm % 3 === 0) toast(`🚗 주행 수당 ${G.payKm}km · <b>+${won(got * 3)}</b>`, 'money', 1800); }
  }
  // 명소 발견
  if (G.frame % 20 === 0) for (const l of W.landmarks) if (!l.place && !S.visited.includes(l.name) && Math.hypot(l.x - sim.x, l.z - sim.z) < l.r) { S.visited.push(l.name); addMoney(2000000, `새로운 장소 발견: <b>${l.name}</b>`); audio.coin(); }
  // 상호작용 안내
  let prompt = '';
  if (P.onFoot) {
    const tp = transit ? transit.prompt(P.px, P.pz) : null;
    const dc = Math.hypot(P.px - sim.x, P.pz - sim.z);
    const hb = tp == null && G.frame % 1 === 0 ? hubNear(P.px, P.pz) : null;
    if (G.shop || (tp == null && !hb && (G.homeHint || G.shopHint >= 0))) prompt = ''; else prompt = tp != null ? tp : hb ? `E: ${hb.kind === 'air' ? '✈️ 항공권 사기' : hb.kind === 'xbus' ? '🚌 고속버스 표 사기' : '🚄 승차권 사기'} (${hb.name})` : dc < P.len / 2 + 3 ? 'E: 차에 타기' : dc > 60 ? 'E: 내 차 부르기' : '';
  }
  else if (sim.kmh < 2) {
    const fz = fuelZone();
    const hb = hubNear(sim.x, sim.z, 90);
    if (hb && !(G.mission && G.mission.riders)) prompt = `E: 내려서 ${hb.kind === 'air' ? '✈️ 항공권 사기' : hb.kind === 'xbus' ? '🚌 고속버스 표 사기' : '🚄 승차권 사기'} (${hb.name})`;
    else
    if (P.own.fuel <= 0.5 && !fz) prompt = '연료가 다 떨어졌어요! E: 긴급출동 (20만원)';
    else if (fz && P.own.fuel < 99 && !G.refuel) prompt = `E: ${P.spec.ev ? '충전하기' : '주유하기'} (${fz.name})`;
    else if (G.refuel) prompt = `${P.spec.ev ? '충전' : '주유'} 중... ${Math.round(P.own.fuel)}%`;
  } else if (P.own.fuel < 12) prompt = `⚠️ ${P.spec.ev ? '배터리' : '연료'}가 얼마 남지 않았어요 — 주유소/충전소를 찾아가세요`;
  prompt = padTxt(prompt); const pe = $('#prompt'); if (pe.textContent !== prompt) { pe.textContent = prompt; pe.classList.toggle('hidden', !prompt); }
  const riding = !!(transit && transit.riding);
  if (riding !== G.wasRiding) { G.wasRiding = riding; document.body.classList.toggle('riding', riding); }

  // ---- 미션 ----
  if (G.mission) G.mission.update(dt, ctx);
  // 🗺️ 명소 도장 (걸어서도 · 차로도)
  if (!G.demo && !G.stage) stampTick(dt, P.onFoot ? P.px : sim.x, P.onFoot ? P.pz : sim.z, ctx);
  // ---- 내비 · 버스 운영 정산 ----
  missionNav();
  const pose = app.playerPose();
  nav.big = !P.onFoot && P.len > 8;
  const ni = nav.update(dt, { ...pose, kmh: P.onFoot ? 0 : sim.kmh }, { camPos: camera.position });
  G.navInfo = ni;
  if (G.frame % 6 === 0) { updateNavHud(ni); updateAssistHud(); }
  if (G.frame % 3 === 0) updateHudProj(ni);
  { const cn = CAMS[G.camMode][0]; nav.updateAR({ x: pose.x, z: pose.z }, !P.onFoot && nav.show3D && (cn === 'driver' || cn === 'interior')); }
  adminTick(env.hour); careerTick(env.hour); carcoTick(env.hour, toast);
  if (G.frame % 6 === 0) BC().tick(dt * 6, !!(G.mission && G.mission.gap), env);
  G.hintT -= dt; if (G.hintT <= 0) $('#hint').classList.add('hidden');
  // 진행 중인 관리자 이벤트 표시 (왼쪽 위 정보판 아래 작게)
  if (G.frame % 60 === 7) { const L = evList(), el = $('#evchip'); const t = L.map((e) => { const E = ADMIN_EVENTS.find((x) => x.id === e.id); return E ? (L.length > 2 ? `${E.icon}${Math.ceil((e.until - Date.now()) / 60000)}분` : `${E.icon} ${E.name} ${Math.ceil((e.until - Date.now()) / 60000)}분`) : ''; }).join(' · '); if (el.textContent !== t) { el.textContent = t; el.classList.toggle('hidden', !t); } }

  // ---- 교통 ----
  hazards.update(dt, dt, P.onFoot ? P.px : sim.x, P.onFoot ? P.pz : sim.z, toast, nav);
  traffic.hour = env.hour;
  traffic.update(dt, G.simT, playerAgent(), camInfo(), desiredTraffic(), env.nightF, mp.agents().concat(hazards.obstacles, (G.mission && G.mission.obst) || []));
  if (traffic.blobOn === undefined) traffic.blobOn = !renderer.shadowMap.enabled; // 진짜 그림자를 끈 화면(태블릿)에서는 차 밑에 납작한 그림자를 깔아요
  if (W.mats && W.mats.treeSh) W.mats.treeSh.opacity = 0.34 * (1 - 0.8 * env.nightF);
  { const P = G.P; traffic.blobUpdate(env.nightF, P && P.obj && P.obj.group && !P.onFoot && !G.shop ? [{ g: P.obj.group, wid: P.wid, len: P.len, beam: !!P.lights }] : null); } // 차 밑 그림자(태블릿) · 밤 전조등 불빛
  if (G.P && G.P.sim) updateRealSigns(dt, G.P.sim.x, G.P.sim.z);
  if (!mp.active && race && race.on && !race.R.solo) race.clear();
  if (race && race.on && (race.R.solo || !mp.active)) race.update(dt);
  if (mp.active) {
    mp.update(dt, (G.simT % 0.75) < 0.4);
    if (race && race.on && !race.R.solo) race.update(dt);
    const o = P.obj;
    mp.publish(dt, { name: S.mp.name, v: P.own.id, c: P.own.color, l: P.own.livery, rt: G.routeForSign ? G.routeForSign.id : null, x: P.onFoot ? P.px : sim.x, z: P.onFoot ? P.pz : sim.z, h: sim.heading, y: P.y, s: sim.kmh, d: (o.doors[0]?.target ? 1 : 0) | (o.doors[1]?.target ? 2 : 0), lt: P.lights, b: (P.blink === -1 || P.hazard ? 1 : 0) | (P.blink === 1 || P.hazard ? 2 : 0) });
    if (G.frame % 30 === 0) { const n = mp.list().length; $('#mpbox').textContent = `👥 채널 ${mp.channel} · ${n}명`; $('#qchat').classList.remove('hidden'); }
  }
  if (!S.settings.peds) for (const p of traffic.peds) { p.active = false; p.mesh.visible = false; }

  // ---- 카메라 / 환경 / 소리 ----
  if (stage && stage.on && G.P && G.P.obj.frontMesh && stage.scene && stage.scene.cam !== 'driver') G.P.obj.frontMesh.visible = true;
  if (!(stage && stage.on && stage.camera(dt, camera))) updateCamera(dt);
  env.update(dt, sim, camera.position);
  if (WARP.on) { if (!app.skyline) app.skyline = new Skyline(scene); app.skyline.update(camera.position, scene.fog); } else if (app.skyline) app.skyline.mesh.visible = false; // ⛰️ 먼 산 능선
  skyEnv(dt);
  setEnvIntensity(0.4 + 0.6 * env.dayF);
  if (!P.cabin) MAT_CABIN.emissiveIntensity = 0.03;
  // 버스: 멈추면 "치익" 브레이크 공기 소리
  if (P.spec.type === 'bus' && !P.onFoot) {
    const k = Math.abs(sim.kmh);
    if (k > 6) G.abArm = true;
    if (G.abArm && k < 0.3) { G.abArm = false; setTimeout(() => audio.airBrake(), 500); }
    // 출발: 한동안 서 있다가 움직이기 시작하면 브레이크 공기가 풀리며 "칙"
    if (k < 0.3) G.stillT = (G.stillT || 0) + dt; else { if ((G.stillT || 0) > 1.2 && audio.airRelease) audio.airRelease(); G.stillT = 0; }
    // 공기 건조기: 시동이 걸려 있으면 가끔 "취익!"
    if (P.engine && G.state === 'play') { G.purgeT = (G.purgeT ?? 18 + Math.random() * 25) - dt; if (G.purgeT < 0) { G.purgeT = 50 + Math.random() * 60; if (audio.airPurge) audio.airPurge(); } }
  }
  if (G.sndFor !== P.own) { G.sndFor = P.own; G.sndProf = GameAudio.profile(P.spec, trimKind(P.spec, P.own.trim)); }
  cfgFx(P, dt);
  audio.engine({ gear: sim.gearN, ret: P.engine && !autod.on && (P.retarder || 0) > 0 && G.thrIn < 0.05 ? P.retarder / 4 : 0, boost: sim.boost, nitro: sim.nitroOn, profile: G.sndProf, brake: G.brkIn > 0.1, premium: P.spec.type !== 'bus' && hasOpt(P.own, 'sound'), on: !P.onFoot && !noFuel && P.engine, rpm: sim.rpm, throttle: G.thrIn, speed: Math.abs(sim.vl), isBus: P.spec.type === 'bus', ev: P.spec.ev, slip: sim.slip, rain: env.w.rain || 0 });
  smoke.update(dt, P); police.update(dt);
  updateHud(dt);
  if (G.frame % 600 === 0) save();
}

function checkViolations(prev, cur) {
  const P = G.P, sim = P.sim;
  if (P.onFoot) return;
  const strict = G.mission && !(G.mission instanceof FreeMission);
  // 신호위반: 앞 범퍼가 정지선을 넘는 순간의 신호로 봐요. 주황불에 넘었으면 위반이 아니에요 (빨간불로 막 바뀐 0.7초도 봐줘요)
  { const L = cur && cur.link, fs = L ? cur.s + P.len / 2 : 0, pf = G.sigL === L ? G.sigS : fs; G.sigL = L; G.sigS = fs;
    if (L && L.to.signal && pf < L.stopS && fs >= L.stopS && sim.kmh > 3 && Math.abs(angDiff(L.heading, sim.heading)) < 1) {
      const st = signalState(L.to, L.axis, G.simT), was = signalState(L.to, L.axis, G.simT - 0.7);
      const turningRight = P.blink === 1 && cur.lane === L.n - 1, red = (q) => q.s === 'R' && q.l !== 'G' && q.l !== 'Y';
      if (st.s === 'G' || st.l === 'G') quest('green', 1);
      if (red(st) && red(was) && !turningRight) {
        G.mission?.onEvent?.('red');
        if (strict) fine(300000, '🚦 신호위반', '🚦 빨간불 신호위반'); else { police.report('red', sim, cur.limit); toast('🚦 신호위반! 빨간불이었어요', 'bad'); }
      }
    } }
  // 과속
  if (cur && cur.limit && sim.kmh > cur.limit + 10) G.speedT += 0.12; else G.speedT = 0;
  if (G.speedT > 3 && G.simT - G.speedWarn > 12) {
    G.speedWarn = G.simT;
    G.mission?.onEvent?.('speed');
    if (strict) fine(200000, '과속', '🏎️ 제한속도 위반'); else police.report('speed', sim, cur.limit);
    if (!strict) toast(`⚠️ 과속 중! 제한속도 ${cur.limit}km/h${(G.kbT ?? -99) > G.simT - 8 && !kbKeepOn() ? ' — 6번 키: 속도 지킴' : ''}`, 'warn');
  }
  // 버스전용차로 (승용차)
  if (P.spec.type !== 'bus' && cur && cur.link && cur.link.bus && cur.lane === cur.link.n - 1 && env.hour >= 7 && env.hour < 21 && sim.kmh > 5 && cur.s < cur.link.stopS - 40) G.busLaneT += 0.12; else G.busLaneT = 0;
  if (G.busLaneT > 3) { G.mission?.onEvent?.('buslane'); G.busLaneT = -20; toast('🚌 버스전용차로예요! 승용차는 다른 차로로 가 주세요', 'warn'); }
  // 중앙버스전용차로 (하루 종일 · 단속 카메라)
  if (P.spec.type !== 'bus' && cur && cur.link && cur.link.cbus && cur.lane === 0 && sim.kmh > 5 && cur.s < cur.link.stopS - 25) G.cbusT = (G.cbusT || 0) + 0.12; else G.cbusT = Math.min(G.cbusT || 0, 0);
  if (G.cbusT > 3) { G.mission?.onEvent?.('buslane'); G.cbusT = -25; if (strict) fine(50000, '📸 중앙버스전용차로 위반 (단속 카메라)', '📸 중앙버스전용차로 위반'); else toast('📸 중앙버스전용차로예요! 빨간 차로는 버스만 다녀요', 'warn'); }
}

// ---- 🏠 우리 집 자리: 아파트 단지 앞 보도 (현관 표시 기둥) ----
let HOME_MK = null;
function homeSpot() {
  if (S.home && S.home.x !== undefined) return { ...S.home, kind: 'home', bi: 0 };
  const sp = W.spawns && (W.spawns.apartment || W.spawns.city); if (!sp) return null;
  const rx = Math.cos(sp.heading), rz = -Math.sin(sp.heading);
  S.home = { x: sp.x + rx * 9, z: sp.z + rz * 9, nx: -rx, nz: -rz };
  return { ...S.home, kind: 'home', bi: 0 };
}
function homeMarker() {
  const h = homeSpot(); if (!h || HOME_MK) return;
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d');
  x.fillStyle = '#2b6cb0'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#fff'; x.font = '900 46px "Noto Sans KR",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏠 우리 집', 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  HOME_MK = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), new THREE.MeshStandardMaterial({ color: 0x555555 })); post.position.y = 1.2; HOME_MK.add(post);
  for (const ry of [0, Math.PI]) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), new THREE.MeshBasicMaterial({ map: t })); sg.position.y = 2.5; sg.rotation.y = ry; HOME_MK.add(sg); }
  HOME_MK.position.set(h.x, groundY(h.x, h.z), h.z); HOME_MK.rotation.y = Math.atan2(h.nx, h.nz);
  scene.add(HOME_MK);
}
// ---- 🏪 가게 안 ----
const SHOP_Y = -60; // 땅 밑에 방을 만들어요 (밖의 건물 · 길은 그대로)
function enterShop(slot) {
  const P = G.P;
  const home = slot.kind === 'home';
  const info = home ? { kind: 'home', name: '🏠 우리 집', menu: [], seed: 1 } : shopInfo(slot, dongAt(slot.x, slot.z));
  const room = home ? buildHomeRoom(info) : buildShopRoom(info);
  room.group.position.set(slot.x, SHOP_Y, slot.z); scene.add(room.group);
  G.shop = { slot, info, room, out: { x: P.px, z: P.pz } };
  P.px = slot.x + room.door.x; P.pz = slot.z + room.door.z + 0.5; P.ph = 0; G.camHeading = 0; G.lookYaw = 0; G.lookPitch = 0;
  S.visits = S.visits || {}; S.visits[info.name] = (S.visits[info.name] || 0) + 1;
  if (home) toast('🏠 <b>우리 집</b>이에요! 침대에서 자면 아침이 되고, TV · 냉장고 · 옷장도 써 보세요 (가까이 가서 <b>E</b>)', 'info', 5000);
  else toast(`🏪 <b>${info.name}</b>에 들어왔어요! 계산대 앞에서 <b>E</b>를 누르면 주문해요${info.special ? ` · ⭐ 대표 메뉴: <b>${info.special}</b>` : ''}`, 'info', 4500);
  audio.tone && audio.tone(880, 0.08, 'sine', 0.04, 0);
  snapCamera();
}
function exitShop() {
  const P = G.P, sh = G.shop; if (!sh) return;
  scene.remove(sh.room.group); sh.room.dispose();
  P.px = sh.slot.x + sh.slot.nx * 1.4; P.pz = sh.slot.z + sh.slot.nz * 1.4; P.ph = Math.atan2(sh.slot.nx, sh.slot.nz); G.camHeading = P.ph;
  G.shop = null; snapCamera();
  toast('🚶 가게에서 나왔어요', 'info', 1500);
}
function shopLocal() { const sh = G.shop; return { x: G.P.px - sh.slot.x, z: G.P.pz - sh.slot.z }; }
function shopInteract() {
  const sh = G.shop, L = shopLocal(), R = sh.room;
  if (Math.hypot(L.x - R.door.x, L.z - R.door.z) < 1.8) return exitShop();
  for (const sp of R.spots || []) if (Math.hypot(L.x - sp.x, L.z - sp.z) < sp.r) return homeAct(sp);
  if (Math.hypot(L.x - R.counter.x, L.z - R.counter.z) < 2.4) return shopOrder();
  toast('계산대 앞에서 E: 주문 · 문 앞에서 E: 나가기', 'info', 1800);
}
function shopOrder() {
  const sh = G.shop, info = sh.info, m = $('#modal');
  const kimbapShop = info.kind === 'kimbap';
  G.state = 'pause';
  const draw = () => {
    const got = S.foods || {}, kn = KIMBAP.filter((k) => got[k[0]]).length;
    m.innerHTML = `<div class="modal-card shop-card"><h3>🏪 ${info.name}</h3><p class="muted">${info.owner}: "어서 오세요! ${info.special ? `오늘은 <b>${info.special}</b> 추천해요 😊` : '천천히 골라 보세요'}" · 영업 ${info.hours}</p>
      <div class="shop-menu">${info.menu.map((it, i) => `<button data-o="${i}" class="${it.n === info.special ? 'sp' : ''}"><span>${it.e}</span><b>${it.n}</b><small>${it.p ? it.p.toLocaleString() + '원' : '무료'}</small>${got[it.n] ? `<em>×${got[it.n]}</em>` : ''}</button>`).join('')}</div>
      ${kimbapShop ? `<p class="muted">🍙 김밥 도감 <b>${kn} / ${KIMBAP.length}</b> — 김밥집마다 파는 김밥이 달라요. 다른 동네 김밥집도 가 보세요!</p>` : ''}
      <p class="muted">내 돈: <b>${S.money.toLocaleString()}원</b></p>
      <div class="modal-btns"><button data-x="1" class="primary">다 골랐어요</button></div></div>`;
    m.classList.remove('hidden');
    m.querySelectorAll('[data-o]').forEach((b) => b.onclick = () => {
      const it = info.menu[+b.dataset.o];
      if (S.money < it.p) { toast('돈이 모자라요 💸', 'warn', 1500); return; }
      S.money -= it.p; S.foods = S.foods || {}; const first = !S.foods[it.n]; S.foods[it.n] = (S.foods[it.n] || 0) + 1;
      const eat = /김밥|라면|떡볶이|순대|어묵|쫄면|찌개|돈까스|오므라이스|우동|라볶이|치킨|빵|케이크|크로플|삼겹살|목살|갈비|냉면|밥|핫바|도시락|과자|아이스크림|우유|아메리카노|라떼|스무디|아이스티|콜라|생수|음료/.test(it.n);
      toast(`${it.e} <b>${it.n}</b> ${eat ? '냠냠! 맛있어요 😋' : '샀어요!'}${it.p ? ` (-${it.p.toLocaleString()}원)` : ''}${first && KIMBAP.some((k) => k[0] === it.n) ? ' · 🍙 김밥 도감에 새로 등록!' : ''}`, 'money', 2600);
      audio.tone && audio.tone(660, 0.06, 'sine', 0.04, 0); saveSoon(); draw();
    });
    m.querySelector('[data-x]').onclick = () => { m.classList.add('hidden'); G.state = 'play'; };
  };
  draw();
}
const SNACKS = [['🍎', '사과'], ['🥛', '우유'], ['🍙', '삼각김밥'], ['🍌', '바나나'], ['🍫', '초콜릿'], ['🧃', '주스'], ['🍕', '어제 남은 피자']];
function homeAct(sp) {
  if (sp.fn) { sp.fn(); toast('📺 채널을 바꿨어요', 'info', 1200); return; }
  if (sp.act === 'fridge') { const s = SNACKS[Math.floor(Math.random() * SNACKS.length)]; toast(`${s[0]} 냉장고에서 <b>${s[1]}</b>을(를) 꺼내 먹었어요. 냠냠!`, 'good', 2200); return; }
  if (sp.act === 'sleep') {
    const f = document.createElement('div'); f.className = 'sleep-fade'; f.innerHTML = '<b>💤 쿨쿨...</b>'; document.body.appendChild(f);
    setTimeout(() => { S.settings.realTime = false; S.world.hour = 7; env.hour = 7; if (G.P.own && !G.P.own.temp) G.P.own.fuel = Math.max(G.P.own.fuel || 0, 100); save(); }, 900);
    setTimeout(() => { f.remove(); toast('☀️ 좋은 아침! 아침 7시예요 · 내 차 기름도 가득 채워 뒀어요', 'good', 3500); }, 2600);
    return;
  }
  if (sp.act === 'wardrobe') { exitShop(); G.state = 'pause'; show('char'); return; }
}
function shopFoot(dt) {
  const P = G.P, sh = G.shop, R = sh.room;
  const run = key('ShiftLeft', 'ShiftRight') ? 3.2 : 1.6;
  let mx = 0, mz = 0;
  if (key('KeyW', 'ArrowUp')) mz += 1; if (key('KeyS', 'ArrowDown')) mz -= 1;
  if (key('KeyA', 'ArrowLeft')) mx += 1; if (key('KeyD', 'ArrowRight')) mx -= 1;
  const yaw = G.camHeading + G.lookYaw, moving = mx || mz;
  if (moving) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let dx = fx * mz + rx * mx, dz = fz * mz + rz * mx; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const L = shopLocal();
    const [nx, nz] = roomMove(R, L.x, L.z, L.x + dx * run * dt, L.z + dz * run * dt);
    P.px = sh.slot.x + nx; P.pz = sh.slot.z + nz; P.ph = Math.atan2(dx, dz); P.pphase += dt * 7;
  }
  const L = shopLocal();
  const sp = (R.spots || []).find((q) => Math.hypot(L.x - q.x, L.z - q.z) < q.r);
  if (sp) hint('E: ' + sp.label);
  else if (Math.hypot(L.x - R.counter.x, L.z - R.counter.z) < 2.4) hint('E: 🧾 주문하기');
  else if (Math.hypot(L.x - R.door.x, L.z - R.door.z) < 1.8) hint('E: 🚪 밖으로 나가기');
  P.person.position.set(P.px, SHOP_Y, P.pz); P.person.rotation.y = P.ph;
  animPed(P.person, P.pphase, !!moving);
  for (const q of R.people) if (q.userData && q.userData.idle !== undefined) animPed(q, (q.userData.idle += dt), false);
}

// ---- 걷기 ----
const _cands = [];
function updateFoot(dt) {
  const P = G.P;
  if (G.shop) return shopFoot(dt);
  const run = key('ShiftLeft', 'ShiftRight') ? 4.5 : 1.7;
  let mx = 0, mz = 0;
  if (key('KeyW', 'ArrowUp')) mz += 1; if (key('KeyS', 'ArrowDown')) mz -= 1;
  if (key('KeyA', 'ArrowLeft')) mx += 1; if (key('KeyD', 'ArrowRight')) mx -= 1;
  const yaw = G.camHeading + G.lookYaw;
  const moving = mx || mz;
  if (moving) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let dx = fx * mz + rx * mx, dz = fz * mz + rz * mx; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    const nx = P.px + dx * run * dt, nz = P.pz + dz * run * dt;
    if (!blocked(nx, nz)) { P.px = nx; P.pz = nz; }
    P.ph = Math.atan2(dx, dz);
    queryColliders(P.px, P.pz, 1, _cands);
    for (const k of _cands) {
      if (k.lvl && k.lvl !== 'both' && k.lvl !== (P.plevel || 'surface')) continue;
      if (k.t === 2) { const q = obNearest(k, P.px, P.pz); const d = Math.hypot(P.px - q.x, P.pz - q.z); if (q.inside) { P.px = q.x + (q.x - k.cx) * 0.02; P.pz = q.z + (q.z - k.cz) * 0.02; } else if (d < 0.3 && d > 0) { P.px = q.x + ((P.px - q.x) / d) * 0.3; P.pz = q.z + ((P.pz - q.z) / d) * 0.3; } }
      else if (k.t === 0) { const cx = clamp(P.px, k.x0, k.x1), cz = clamp(P.pz, k.z0, k.z1); const d = Math.hypot(P.px - cx, P.pz - cz); if (d < 0.3 && d > 0) { P.px = cx + ((P.px - cx) / d) * 0.3; P.pz = cz + ((P.pz - cz) / d) * 0.3; } }
      else { const d = Math.hypot(P.px - k.x, P.pz - k.z); if (d < k.r + 0.3 && d > 0) { P.px = k.x + ((P.px - k.x) / d) * (k.r + 0.3); P.pz = k.z + ((P.pz - k.z) / d) * (k.r + 0.3); } }
    }
    P.pphase += dt * (run > 2 ? 12 : 7);
  }
  const pl = levelAt(P.px, P.pz, P.plevel || 'surface'); P.plevel = pl.level;
  P.person.position.set(P.px, pl.y, P.pz);
  P.person.rotation.y = P.ph;
  animPed(P.person, P.pphase, !!moving);
  if (W.shopNear && (G.frame & 7) === 0) { const sh = W.shopNear(P.px, P.pz); G.shopHint = sh ? sh.kind : -1; const hm = homeSpot(); G.homeHint = !!(hm && Math.hypot(P.px - hm.x, P.pz - hm.z) < 4); }
  const tpNear = transit && transit.prompt(P.px, P.pz);
  if (tpNear) { /* 지하철 · 버스 정류장이 먼저 */ } else if (G.homeHint) hint('E: 🏠 우리 집 들어가기');
  else if (G.shopHint >= 0) hint('E: 🏪 가게 들어가기');
}

// ---- 플레이어 모델 반영 ----
function syncPlayerModel(dt, blinkOn = false) {
  const P = G.P, sim = P.sim, o = P.obj;
  const lv = levelAt(sim.x, sim.z, sim.level);
  P.y = lerp(P.y, lv.y, dt ? Math.min(1, dt * (lv.ramp !== undefined || Math.abs(lv.y) > 0.5 ? 20 : 8)) : 1);
  const fx = Math.sin(sim.heading) * P.len / 2, fz = Math.cos(sim.heading) * P.len / 2;
  const yf = levelAt(sim.x + fx, sim.z + fz, sim.level).y, yr = levelAt(sim.x - fx, sim.z - fz, sim.level).y;
  const slope = Math.abs(yf - yr) > 0.25 ? -Math.atan((yf - yr) / P.len) : 0;
  // 🛞 연석 · 화단 턱 · 보도: 앞바퀴와 뒷바퀴가 밟은 높이만큼 차가 올라가고 기울어요
  { const on = sim.level === 'surface' && Math.abs(P.y) < 60, ax = Math.sin(sim.heading) * sim.wb / 2, az = Math.cos(sim.heading) * sim.wb / 2, sF = on ? stepY(sim.x + ax, sim.z + az) : 0, sR = on ? stepY(sim.x - ax, sim.z - az) : 0;
    if (dt && Math.abs(sF - (P.sF0 || 0)) > 0.08 && Math.abs(sim.vl) > 0.4) { const k = Math.min(1.6, 0.35 + Math.abs(sim.kmh) / 28); if (!(P.bumpT > 0)) { P.bumpT = 0.4; P.bumpAmp = k; audio.bump(); G.shake = Math.max(G.shake || 0, k * 0.4); } if (sF > (P.sF0 || 0)) { sim.vx *= 0.93; sim.vz *= 0.93; sim.vl *= 0.93; } }
    P.sF0 = sF; const q = dt ? Math.min(1, dt * (5 + Math.abs(sim.vl) * 2.5)) : 1; P.stF = lerp(P.stF || 0, sF, q); P.stR = lerp(P.stR || 0, sR, q); }
  o.group.position.set(sim.x, P.y + (P.stF + P.stR) / 2, sim.z);
  o.group.rotation.order = 'YXZ';
  o.group.rotation.y = sim.heading;
  P.slope = lerp(P.slope || 0, slope, dt ? Math.min(1, dt * 10) : 1);
  o.group.rotation.x = P.slope - Math.atan((P.stF - P.stR) / sim.wb);
  const bump = (P.bumpT > 0 ? Math.sin((0.4 - P.bumpT) * 16) * 0.025 * (P.bumpAmp || 1) : 0) + (G.sinkT ? 0.25 : 0);
  o.body.rotation.x = sim.pitch + bump;
  o.body.rotation.z = sim.rollA + (o.kneel || 0) * 0.02;
  for (const w of o.wheels) {
    w.spin.rotation.x += (sim.vl / w.r) * dt;
    if (w.front) w.pivot.rotation.y = sim.steer;
  }
  if (o.steeringWheel) {
    o.steeringWheel.rotation.z = -(sim.steer / Math.max(0.1, sim.maxSteer || 0.6)) * Math.PI * 2.5; // 끝에서 끝까지 2.5바퀴
    // 화면 핸들과 겹치지 않게: 화면 패드가 보일 때 운전석 시점에서는 실내 핸들을 숨김
    o.steeringWheel.visible = P.spec.type === 'bus' || !(showPads && CAMS[G.camMode][0] === 'driver');
  }
  if (o.updateDoors) o.updateDoors(dt);
  const L = o.lights;
  const night = env ? env.nightF : 0;
  // 💡 오토 라이트: 어두워지거나 비 · 안개면 전조등이 저절로 켜져요 (전조등 버튼을 직접 누르면 그때부터는 내 마음대로)
  if (P.lightsAuto !== false && env && !P.onFoot) { const want = night > (P.lights ? 0.03 : 0.07) || ['rain', 'storm', 'fog'].includes(env.weather); if (want !== !!P.lights) { P.lights = want; if (want && G.state === 'play' && (G.simT || 0) > 3) toast('💡 어두워서 전조등이 저절로 켜졌어요', 'info', 1800); } }
  L.head.emissiveIntensity = P.lights ? 3 : 0.15;
  if (W.farMats && G.frame % 30 === 0) { const fk = 1 - 0.74 * night; for (const fm of W.farMats) fm.color.setScalar(fk); } // 바깥 고리 건물: 밤엔 어둡게
  const braking = sim.brakeIn > 0.1 || (Math.abs(sim.vl) < 0.1 && G.brkIn > 0.1);
  L.tail.emissiveIntensity = (P.lights || night > 0.3 ? 0.7 : 0.12) + (braking ? 2.5 : 0);
  L.tail.emissive.setHex(braking ? 0xff0000 : 0xff1414);
  if (o.brakeGlow) { const bgw = o.brakeGlow; bgw.mat.opacity = braking ? 1 : P.lights || night > 0.3 ? 0.28 : 0; bgw.hi.color.setHex(braking ? 0xff1a1a : 0x3a0606); }
  L.rev.emissiveIntensity = sim.gear === 'R' ? 2 : 0;
  const bl = (P.hazard || P.blink === -1) && blinkOn, br = (P.hazard || P.blink === 1) && blinkOn;
  L.indL.emissiveIntensity = bl ? 3 : 0; L.indR.emissiveIntensity = br ? 3 : 0;
  for (const sp of P.spots) sp.intensity = P.lights ? 260 : 0;
  for (const w of o.wipers) w.rotation.z = P.wiper ? -1.45 + (0.5 - 0.5 * Math.cos(P.wiperPh)) * 1.35 : lerp(w.rotation.z, -1.45, 0.2);
  const dashHiOn = dashHi.style.display === 'block';
  const dashDrv = CAMS[G.camMode][0] === 'driver'; // 운전석 시점: 바늘이 부드럽게 움직이게 자주 그림 (다른 시점은 가끔)
  if (o.dash && G.frame % (dashHiOn ? 2 : dashDrv ? (Q === 'low' ? 3 : 2) : Q === 'low' ? 12 : 5) === (dashDrv && Q === 'low' && !dashHiOn ? 1 : 0)) {
    if (o.setGearPad) o.setGearPad(P.gearMode === 'R' ? 'R' : P.gearMode === 'N' || P.gearMode === 'P' || P.park ? 'N' : P.gearMode === '1' || P.gearMode === '2' || P.gearMode === '3' ? P.gearMode : 'D'); // 버튼식 변속기 불
    o.dash.draw({ cam: G.dashCam, kneel: (o.kneel || 0) > 0.3, kmh: sim.kmh, rpm: sim.rpm, gear: sim.manual ? (sim.mg === -1 ? 'R' : sim.mg === 0 ? 'N' : String(sim.mg)) : P.gearMode !== 'auto' ? P.gearMode : sim.ev ? (sim.gear === 'R' ? 'R' : sim.kmh < 0.5 && G.thrIn < 0.05 ? 'N' : 'D') : sim.gear === 'R' ? 'R' : 'D' + sim.gearN, fuel: P.own.fuel, ev: P.spec.ev, power: G.thrIn, blinkL: bl, blinkR: br, lights: P.lights, park: key('Space') || P.park, doorF: o.doors[0]?.t > 0.05, doorR: o.doors[1]?.t > 0.05, bell: P.bell, brake: G.brkIn || 0, belt: true, limit: G.road && G.road.limit, hour: env.hour, stop: G.mission && G.mission.stop ? G.mission.stop.name : '', cruise: autod.on ? autod.set : 0, retarder: (G.brkIn || 0) > 0.15 && sim.kmh > 8, outTemp: { snow: -3, rain: 14, storm: 15, fog: 12 }[env.weather] ?? (8 + 10 * env.dayF), gap: G.mission && G.mission.gap ? G.mission.gap.info : null, noTex: dashHiOn, sweep: G.sweepT > 0 ? Math.sin(Math.PI * (1 - G.sweepT / 1.6)) : 0, airReset: G.airReset ? (G.airReset = false, true) : false, ret: P.retarder || 0, off: !P.engine, len: P.len, wid: P.wid, trip: (sim.odo || 0) / 1000, odo: 12000 + (S.stats.km || 0), ...(o.dash.around ? dashAround(P, sim) : null) });
    if (G.sweepT > 0) G.sweepT -= dt;
  }
  // 작은 화면: 왼쪽 내비 카드가 미션 카드를 가리면 미션 카드를 내비 카드 오른쪽으로
  if (G.frame % 15 === 7) {
    const mc = document.getElementById('mission'), nv = document.getElementById('navui');
    // 낮은 가로 화면(태블릿·폰): 미션 카드가 있으면 큰 회전 안내 카드는 숨기고 가운데 안내 막대만 (겹침 방지)
    const short = innerHeight < 620, hasM = !!(mc && mc.innerHTML && mc.offsetParent);
    document.body.classList.toggle('shortmis', short && hasM);
    // 운전석 시점 + 미션: 앞유리를 가리지 않게 미션 카드는 왼쪽 정보판 아래로, 큰 내비 카드 · 안내 막대는 숨김 (미션 카드에 같은 정보)
    const drvM = document.body.dataset.cam === 'driver' && hasM && S.settings.hudSimple === false; // 간단 화면: 어느 시점이든 안내판 자리가 같아요 (위 가운데)
    document.body.classList.toggle('drvmis', drvM);
    // 내비 카드는 숨기지 않고 오른쪽으로 (BIS 단말기가 있으면 그 아래)
    const side = drvM || (short && hasM);
    document.body.classList.toggle('navside', side); document.body.classList.toggle('short', short);
    if (side && nv) {
      const ref = document.getElementById('topRight');
      const rr = ref && ref.getBoundingClientRect(), hz = parseFloat(getComputedStyle(nv.parentElement).zoom) || 1;
      let bot = rr && rr.height ? rr.bottom : 102;
      // 미니맵이 내비 카드 위쪽에 걸쳐 있으면 미니맵 아래로 (지도 안 가리게)
      const mm0 = document.getElementById('minimap'), mR = mm0 && mm0.offsetParent ? mm0.getBoundingClientRect() : null, nW = nv.getBoundingClientRect().width || 270 * hz;
      if (mR && mR.height && mR.top < innerHeight * 0.4 && mR.right > innerWidth - 12 - nW) bot = Math.max(bot, mR.bottom);
      const t = Math.round((bot + 8) / hz) + 'px';
      if (nv.style.top !== t) nv.style.top = t;
    } else if (nv) {
      // 간단 화면: 왼쪽 위 정보판이 작아졌으니 내비 카드 · 단속 알림을 그 바로 아래로 붙여요
      let t = '';
      if (document.body.classList.contains('hud-s')) { const tl = document.getElementById('topLeft'), r = tl && tl.offsetParent ? tl.getBoundingClientRect() : null, hz = parseFloat(getComputedStyle(nv.parentElement).zoom) || 1; if (r && r.height) t = Math.round((r.bottom + 10) / hz) + 'px'; }
      if (nv.style.top !== t) nv.style.top = t;
      const cw = document.getElementById('camwarn'); if (cw && cw.style.top !== t) cw.style.top = t;
    }
    if (mc && drvM) {
      const tl = document.getElementById('money'), box = tl && (tl.closest('.panel') || tl.parentElement), r = box && box.getBoundingClientRect();
      const t = r && r.height ? Math.round(r.bottom + 8) + 'px' : '150px';
      if (mc.style.left !== '10px') mc.style.left = '10px';
      if (mc.style.top !== t) mc.style.top = t;
    } else if (mc) {
      let l = '', t = '';
      if (!side && document.body.classList.contains('compact') && nv && !nv.classList.contains('hidden') && nv.offsetParent && mc.innerHTML) {
        const r = nv.getBoundingClientRect();
        if (r.width) { l = Math.round(r.right + 10) + 'px'; t = Math.round(r.top) + 'px'; }
      }
      // 오른쪽 위 버튼 줄과 겹치면 버튼 줄 아래로 내림 (태블릿 가로 화면)
      if (!t && mc.innerHTML) {
        const tr = document.getElementById('topRight'), a = tr && tr.getBoundingClientRect();
        const prevTop = mc.style.top; mc.style.top = ''; const b = mc.getBoundingClientRect(); mc.style.top = prevTop;
        if (a && a.width && b.width && b.right > a.left && b.left < a.right && b.top < a.bottom) t = Math.round(a.bottom + 8) + 'px';
      }
      if (mc.style.left !== l) mc.style.left = l;
      if (mc.style.top !== t) mc.style.top = t;
    }
  }
  // 운전석 시점: 내비 안내 막대가 미션 카드를 가리지 않게 카드 바로 아래로
  if (G.frame % 15 === 0) {
    const nb = document.getElementById('nav-bar'), mc = document.getElementById('mission');
    if (nb) {
      const drv = document.body.dataset.cam === 'driver', r = mc && mc.offsetParent && mc.innerHTML ? mc.getBoundingClientRect() : null;
      // 운전석 시점(미션 없음): 안내 막대를 앞유리 대신 오른쪽 지도 아래로
      const mm = document.getElementById('minimap'), mr = mm && mm.offsetParent ? mm.getBoundingClientRect() : null;
      const side = drv && !r && mr && mr.height;
      const top = side ? Math.round(mr.bottom + 10) + 'px' : drv && r && r.height ? Math.round(r.bottom + 8) + 'px' : '';
      if (nb.style.top !== top) nb.style.top = top;
      nb.classList.toggle('side', !!side);
    }
  }
  if (o.hu) {
    const huOn = huHi.style.display === 'block';
    if (G.frame % (huOn ? (Q === 'low' ? 6 : Q === 'medium' ? 4 : 3) : Q === 'low' ? 20 : 10) === 0) {
      const mm = G.mission?.minimap?.();
      o.hu.draw({ x: sim.x, z: sim.z, heading: sim.heading, kmh: sim.kmh, level: sim.level, limit: G.road && G.road.limit, road: G.road && G.road.name, nav: nav && nav.active ? nav : null, path: mm && mm.navPts, hour: env.hour, fuel: P.own.fuel, ev: P.spec.ev, gear: P.park ? 'P' : sim.gear === 'R' ? 'R' : sim.ev && sim.kmh < 0.5 && G.thrIn < 0.05 ? 'N' : 'D', blinkL: P.blink === -1 || P.hazard, blinkR: P.blink === 1 || P.hazard, trip: (S.stats.km || 0) % 1000, outTemp: { snow: -3, rain: 14, storm: 15, fog: 12 }[env.weather] ?? (8 + 10 * env.dayF), noTex: huOn });
    }
  }
}

// ===================== 카메라 =====================
const _v = new THREE.Vector3(), _t = new THREE.Vector3();
function snapCamera() { G.snap = true; }
function updateCamera(dt) {
  const P = G.P, sim = P.sim, o = P.obj;
  const name = CAMS[G.camMode][0];
  if (document.body.dataset.cam !== name) document.body.dataset.cam = name;
  const isBus = P.spec.type === 'bus';
  if (o.frontMesh && name !== 'driver' && name !== 'interior') o.frontMesh.visible = true;
  let hd = G.shop ? G.camHeading : sim.heading; // 가게 안: 내가 돌린 방향 그대로
  if (sim.vl < -1 && name === 'chase' && !G.shop) hd = sim.heading; // 후진 시에도 뒤에서
  let d = hd - G.camHeading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  G.camHeading += d * Math.min(1, dt * (isBus ? 2.5 : 3.5));
  if (G.snap) { G.camHeading = hd; }
  if (performance.now() - G.lastLook > 1800 && (name === 'chase') && !G.shop) { G.lookYaw *= 1 - Math.min(1, dt * 2); G.lookPitch *= 1 - Math.min(1, dt * 2); }
  { const want = name === 'chase' && !P.onFoot && !G.shop ? clamp((Math.abs(sim.kmh) - 45) / 75, 0, 1) * 9 : 0; G.fovK = (G.fovK || 0) + (want - (G.fovK || 0)) * Math.min(1, dt * 1.6); } // 🏎️ 빨리 달릴수록 화면이 살짝 넓어져서 속도감이 나요 (뒤에서 보는 시점만)
  camera.near = 0.1; camera.fov = 62 + (name === 'chase' ? G.fovK : 0);
  if (P.onFoot && transit && transit.camera(camera, dt)) {
    // 버스 승객 시점
  } else if (P.onFoot) {
    const yaw = G.camHeading + G.lookYaw;
    G.camHeading = P.ph * 0 + G.camHeading;
    const dist = 4.5 * G.zoom;
    const py = P.person.position.y;
    _v.set(P.px - Math.sin(yaw) * dist, py + 2.0 + G.lookPitch * -3, P.pz - Math.cos(yaw) * dist);
    if (P.plevel === 'ug' && !G.shop) _v.y = Math.min(_v.y, -0.9);
    if (G.shop) { const sh = G.shop, R = sh.room; _v.x = clamp(_v.x, sh.slot.x - R.W / 2 + 0.25, sh.slot.x + R.W / 2 - 0.25); _v.z = clamp(_v.z, sh.slot.z - R.D / 2 + 0.25, sh.slot.z + R.D / 2 - 0.25); _v.y = clamp(_v.y, SHOP_Y + 1.2, SHOP_Y + R.H - 0.25); }
    camera.position.lerp(_v, G.snap ? 1 : Math.min(1, dt * 8));
    camera.lookAt(P.px, py + 1.4, P.pz);
  } else if (name === 'chase' || name === 'orbit') {
    const yaw = (name === 'orbit' ? hd : G.camHeading) + G.lookYaw + (name === 'orbit' ? Math.PI * 0.75 : 0);
    const art = P.spec.artic ? 1.45 : 1; // 굴절버스: 뒤칸까지 보이게 더 멀리
    const dist = (isBus ? 15 : 7.2) * art * G.zoom * (name === 'orbit' ? 1.15 : 1);
    const hgt = (isBus ? 4.8 * art : 2.4) * (0.6 + G.zoom * 0.4) + G.lookPitch * -6;
    _v.set(sim.x - Math.sin(yaw) * dist, P.y + Math.max(0.6, hgt), sim.z - Math.cos(yaw) * dist);
    if (blocked(_v.x, _v.z) && sim.x < -600) _v.y += 8;
    if (sim.level === 'ug' || (UG && levelAt(sim.x, sim.z, sim.level).ramp > 0.3)) _v.y = Math.min(_v.y, -0.9);
    camera.position.lerp(_v, G.snap ? 1 : Math.min(1, dt * 7));
    _t.set(sim.x + Math.sin(hd) * 3, P.y + (isBus ? 2.2 : 1.1), sim.z + Math.cos(hd) * 3);
    camera.lookAt(_t);
  } else if (name === 'driver' || name === 'interior') {
    if (o.frontMesh) o.frontMesh.visible = false;
    const eye = (name === 'driver' ? o.driverEye : o.interiorEye).clone();
    o.body.localToWorld(eye);
    camera.position.copy(eye);
    const wide = camera.aspect > 1.75 && name === 'driver' ? (isBus ? 0.11 : -0.03) : 0; // 넓은 화면: 조금 위를 봐서 도로가 가운데로
    const yaw = sim.heading + G.lookYaw, pit = G.lookPitch + wide + (name === 'driver' ? (o.defaultPitch ?? -0.08) - (G.dashLift || 0) : -0.05);
    _t.set(eye.x + Math.sin(yaw) * Math.cos(pit) * 10, eye.y + Math.sin(pit) * 10, eye.z + Math.cos(yaw) * Math.cos(pit) * 10);
    camera.lookAt(_t);
    // 아주 넓은 가로 화면(태블릿 · 폰)에선 세로 시야를 줄여 천장 · 계기판 대신 앞 도로가 크게 보이게 (가로 시야는 유지)
    let vf = name === 'driver' ? (isBus ? 82 : 76) : 75;
    if (camera.aspect > 1.75) { const hf = (isBus ? 108 : 100) * Math.PI / 180; vf = Math.max(isBus ? 56 : 52, Math.min(vf, 2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI)); }
    camera.near = 0.05; camera.fov = vf / Math.sqrt(name === 'driver' ? G.zoom : 1);
    if (isBus && name === 'driver' && o.tablet && o.tablet.fit) o.tablet.fit(o.driverEye, wide + (o.defaultPitch ?? -0.08) - (G.dashLift || 0), Math.tan(vf * Math.PI / 360) * camera.aspect); // 화면이 좁아도 태블릿이 다 보이게
  } else if (name === 'svm') {
    // 서라운드 뷰: 차 위에서 내려다보기
    const h = (isBus ? 26 : 13) * G.zoom;
    _v.set(sim.x - Math.sin(sim.heading) * h * 0.18, P.y + h, sim.z - Math.cos(sim.heading) * h * 0.18);
    camera.position.lerp(_v, G.snap ? 1 : Math.min(1, dt * 8));
    camera.up.set(Math.sin(sim.heading), 0, Math.cos(sim.heading));
    camera.lookAt(sim.x, P.y, sim.z);
    camera.up.set(0, 1, 0);
    camera.fov = 62; camera.near = 0.3;
  } else if (name === 'free') {
    const f = G.free;
    const sp = (key('ShiftLeft', 'ShiftRight') ? 60 : 18) * dt;
    const fx = Math.sin(f.yaw) * Math.cos(f.pitch), fy = Math.sin(f.pitch), fz = Math.cos(f.yaw) * Math.cos(f.pitch);
    const rx = -Math.cos(f.yaw), rz = Math.sin(f.yaw);
    if (key('KeyW', 'ArrowUp')) f.pos.add(_v.set(fx, fy, fz).multiplyScalar(sp));
    if (key('KeyS', 'ArrowDown')) f.pos.add(_v.set(fx, fy, fz).multiplyScalar(-sp));
    if (key('KeyA', 'ArrowLeft')) f.pos.add(_v.set(-rx, 0, -rz).multiplyScalar(sp));
    if (key('KeyD', 'ArrowRight')) f.pos.add(_v.set(rx, 0, rz).multiplyScalar(sp));
    if (key('KeyR', 'PageUp')) f.pos.y += sp; if (key('KeyF', 'PageDown')) f.pos.y = Math.max(0.5, f.pos.y - sp);
    camera.position.copy(f.pos);
    camera.lookAt(f.pos.x + fx, f.pos.y + fy, f.pos.z + fz);
  }
  if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake * 0.5; camera.position.y += (Math.random() - 0.5) * G.shake * 0.4; G.shake = Math.max(0, G.shake - dt * 2.5); }
  camera.updateProjectionMatrix();
  G.snap = false;
  $('#camname').textContent = P.onFoot ? '🚶' : '📷'; $('#camname').title = (P.onFoot ? '걷기' : CAMS[G.camMode][1]) + ' — 카메라 바꾸기 (C)';
}

// ===================== 렌더 =====================
// ---- 성능 자동 조절: 해상도 · 먼 곳 작은 물체 숨기기 · 그림자/거울 갱신 주기 ----
const PERF = { base: worldPR(), pr: worldPR(), acc: 0, n: 0, slow: 0 };
function perfTick(rawDt) {
  // 첫 화면(전시장)은 가벼워서 늘 또렷하게: 뒤에서 지도를 만드느라 잠깐 느려져도 해상도를 낮추지 않아요
  if (G.state === 'menu') { const mp = Math.min(devicePixelRatio || 1, 2); PERF.acc = 0; PERF.n = 0; PERF.wasMenu = true; PERF.pr = mp; return; }
  if (PERF.wasMenu) { PERF.wasMenu = false; PERF.pr = PERF.base; } // 운전 시작: 원래 해상도로
  PERF.acc += rawDt; PERF.n++;
  if (PERF.acc < 2) return;
  const fps = PERF.n / PERF.acc; PERF.acc = 0; PERF.n = 0;
  PERF.fps = fps;
  if (S.settings.autoRes === false) return;
  let pr = PERF.pr;
  if (fps < 45) pr = Math.max(S.settings.sharp ? 1 : LITE && fps < 24 ? 0.6 : 0.8, pr - (fps < 30 ? 0.12 : 0.06)); // 태블릿이 많이 버벅이면 더 낮춰요 // 너무 흐려지지 않게 아래 한계를 올렸어요
  else if (fps > 57) pr = Math.min(PERF.base, pr + 0.05);
  PERF.slow = fps < 40 ? Math.min(3, PERF.slow + 1) : Math.max(0, PERF.slow - 1);
  if (Math.abs(pr - PERF.pr) > 0.01) PERF.pr = pr; // 풍경 해상도만 바꿔요 (계기판 · 태블릿은 늘 또렷)
}
function lodTick() {
  const cx = camera.position.x, cz = camera.position.z, k = (PERF.slow >= 2 ? 0.7 : 1) * (0.4 + QF * 0.6);
  for (const l of W.lod) { const d = Math.hypot(l.x - cx, l.z - cz) - 430; l.m.visible = d < l.far * k; }
  instLodTick(cx, cz); if (LITE) detailTick(cx, cz, PERF.slow >= 2 ? 380 : 520);
  const fogFar = scene.fog ? scene.fog.far : 3000;
  const far = clamp(fogFar + 150, 500, 3600);
  if (Math.abs(camera.far - far) > 20) { camera.far = far; camera.updateProjectionMatrix(); }
}
function render() {
  // 그림자: 고화질은 매 프레임, 그 밖에는 2프레임마다 (느리면 3프레임마다)
  const every = Q === 'high' && PERF.slow < 2 ? 1 : PERF.slow >= 2 || Q !== 'high' ? 3 : 2;
  if (G.frame % every === (every === 3 ? 2 : 0)) renderer.shadowMap.needsUpdate = true;
  if (G.frame % 10 === 0 && G.state !== 'menu') lodTick();
  if (env && env.stars) { const k = PERF.pr / NPR; env.stars.material.size = 2.2 * k; env.snow.material.size = 0.18 * k; } // 점은 화소 크기라 풍경 해상도에 맞춰요
  const P = G.P;
  const cam = CAMS[G.camMode][0];
  const showMirrors = G.state === 'play' && G.mirrorsOn && P && !P.onFoot && (cam === 'driver' || (P.spec.type === 'bus' && cam === 'interior'));
  const busMirrors = P && P.obj.mirrorFaces && G.state !== 'loading' && G.state !== 'menu' && camera.position.distanceTo(P.obj.group.position) < 30;
  const ME = LITE ? 6 : PERF.slow >= 2 || Q === 'low' ? 4 : 2;
  if ((showMirrors || busMirrors) && G.frame % ME === 0) {
    const i = (G.frame / ME) % 2 | 0;
    const o = P.obj, sim = P.sim;
    const mp = o.body.localToWorld(P.spec.type === 'bus' ? new THREE.Vector3((i === 0 ? 1 : -1) * (P.spec.wid / 2 + 0.3), P.spec.hei - 1.25, P.spec.len / 2 - 0.4) : o.mirrorPos[i].clone());
    // 버스 바깥 거울은 세로로 길어요: 화면 위 거울을 안 켰으면 거울 모양 그대로(세로) 그려서 찌그러지지 않게
    const tall = P.spec.type === 'bus' && !showMirrors, tw = tall ? Math.round(MRH * 1.1) : MRW, th = tall ? Math.round(MRW * 1.1) : MRH;
    if (mirrorRT[i].width !== tw || mirrorRT[i].height !== th) mirrorRT[i].setSize(tw, th);
    mirrorCam[i].aspect = tall ? 0.56 : 360 / 220; mirrorCam[i].fov = tall ? 52 : P.spec.type === 'bus' ? 42 : 34; mirrorCam[i].updateProjectionMatrix();
    const s = Math.sin(sim.heading), c = Math.cos(sim.heading);
    const side = i === 0 ? 1 : -1; // 0: 왼쪽(+X), 1: 오른쪽
    const lx = c * side, lz = -s * side;
    mirrorCam[i].position.copy(mp);
    mirrorCam[i].lookAt(mp.x - s * 10 + lx * 1.4, mp.y - 0.6, mp.z - c * 10 + lz * 1.4);
    if (o.mirrorFaces) o.mirrorFaces.forEach((f) => (f.visible = false));
    // 거울은 가까운 곳까지만 그려요: 그 너머는 까만색이 아니라 하늘 · 안개 색으로 부드럽게 사라지게
    const fg = scene.fog, fn = fg.near, ff = fg.far, mf = mirrorCam[i].far; renderer.getClearColor(mirCC); const ca = renderer.getClearAlpha();
    fg.near = Math.min(fn, mf * 0.45); fg.far = Math.min(ff, mf * 0.97); renderer.setClearColor(fg.color, 1);
    renderer.setRenderTarget(mirrorRT[i]);
    renderer.render(scene, mirrorCam[i]);
    renderer.setRenderTarget(null);
    fg.near = fn; fg.far = ff; renderer.setClearColor(mirCC, ca);
    if (o.mirrorFaces) o.mirrorFaces.forEach((f) => (f.visible = true));
  }
  // ---- 작은 어라운드뷰 · 문 카메라 ----
  const inVeh = G.state === 'play' && P && !P.onFoot && !G.photo && !G.demo;
  const showAround = inVeh && G.mirrorsOn && S.settings.aroundMini !== false && !camv.on && cam !== 'free' && cam !== 'svm'; // 🪞 화면 보조 버튼 하나로 거울 · 어라운드뷰를 같이 켜고 꺼요
  const isBus = inVeh && P.spec.type === 'bus';
  const dOpen = isBus && P.obj.doors && P.obj.doors.some((d) => d.t > 0.05);
  const showDoor = dOpen && (cam === 'driver' || cam === 'interior');
  if (G.paneBus !== !!isBus) { G.paneBus = !!isBus; layoutMirrors(); }
  if (showAround && G.frame % (LITE ? 6 : 3) === 1) {
    const sim = P.sim, y = P.y || 0, L = P.spec.len || 4.6, fx = Math.sin(sim.heading), fz = Math.cos(sim.heading);
    aroundCam.position.set(sim.x, y + Math.max(10, L * 2.1), sim.z); aroundCam.up.set(fx, 0, fz); aroundCam.lookAt(sim.x, y, sim.z);
    renderer.setRenderTarget(PANE_RT.around); renderer.render(scene, aroundCam); renderer.setRenderTarget(null);
  }
  if (showDoor && G.frame % (LITE ? 4 : 2) === 0) {
    // 문 카메라: 버스 오른쪽(문 쪽) 바깥 위에서 뒷문 · 앞문을 내려다봐요 → 손님이 타고 내리는 게 보여요
    const sim = P.sim, y = P.y || 0, L = P.spec.len, Wd = P.spec.wid, fx = Math.sin(sim.heading), fz = Math.cos(sim.heading), rx = -fz, rz = fx; // rx: 오른쪽(문 쪽)
    const rearOpen = P.obj.doors[1] && P.obj.doors[1].t > 0.05, zc = rearOpen ? L / 2 - 2.55 - (P.spec.wb || 5.8) + 1.85 : L / 2 - 1.0;
    const cx = sim.x + fx * zc, cz = sim.z + fz * zc;
    doorCam.position.set(cx + rx * (Wd / 2 + 0.3) + fx * 1.6, y + 3.0, cz + rz * (Wd / 2 + 0.3) + fz * 1.6);
    doorCam.lookAt(cx + rx * (Wd / 2 + 1.2) - fx * 0.3, y + 0.3, cz + rz * (Wd / 2 + 1.2) - fz * 0.3);
    renderer.setRenderTarget(PANE_RT.door); renderer.render(scene, doorCam); renderer.setRenderTarget(null);
  }
  paneQuads.around.visible = paneFrames.around.visible = aroundMe.visible = !!showAround;
  paneQuads.door.visible = paneFrames.door.visible = !!showDoor;
  if (G.frame % 10 === 0) { const tg = (id, v) => { const e = document.getElementById(id); if (e) e.classList.toggle('hidden', !v); }; tg('pl-door', showDoor); tg('pl-around', showAround); tg('pl-mir', showMirrors && isBus && !G.photo); }
  if (G.state === 'menu') { view.world(showroom.scene, showroom.cam || camera, PERF.pr); return; }
  if (camera.view && camera.view.enabled) { camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  if (window.__camPose) { const q = window.__camPose; camera.position.set(q[0], q[1], q[2]); camera.lookAt(q[3], q[4], q[5]); camera.updateMatrixWorld(); } // 개발용 촬영 시점
  if (G.mission instanceof DuoMission && G.state !== 'menu') { renderDuo(G.mission); return; }
  if (window.__camOV) { const o = window.__camOV; camera.position.set(o[0], o[1], o[2]); camera.lookAt(o[3], o[4], o[5]); camera.updateMatrixWorld(); } // 시험용 카메라
  sideCamFrame(Math.min(0.1, (performance.now() - (G.scT || performance.now())) / 1000)); G.scT = performance.now();
  if (fxOn()) { if (!post) post = new PostFX(renderer); post.render(scene, camera, env.nightF, PERF.pr); view.pr = PERF.pr; } else view.world(scene, camera, PERF.pr);
  { // 계기판 · 태블릿만 진짜 화소로 한 번 더
    const o = P && P.obj; if (o && G.state !== 'loading' && !P.onFoot && !G.photo && (cam === 'driver' || cam === 'interior')) view.screens(scene, camera, o.group, [o.dashMesh, o.tablet && o.tablet.mesh, o.tablet && o.tablet.split && o.tablet.navMesh, sidec.where.includes('hu') && o.huMesh]); else view.rects.length = 0;
  }
  dashOverlay();
  if (G.shotCb) { const cb = G.shotCb; G.shotCb = null; try { cb(renderer.domElement.toDataURL('image/jpeg', 0.92)); } catch (e) { toast('사진을 찍지 못했어요', 'bad'); } }
  const mirOn = showMirrors && !G.photo;
  mirrorQuads.forEach((m) => (m.visible = mirOn)); mirrorFrames.forEach((m) => (m.visible = mirOn));
  if (!mirOn) bcaIcons.forEach((m) => (m.visible = false));
  const popOn = sidec.pool.some((p) => p.host === overlay && p.mesh.visible);
  if ((mirOn || showAround || showDoor || popOn) && !G.photo && G.state === 'play') {
    if (mirOn && G.bcaDemo) forceBlindCar(P);
    if (mirOn && (G.frame % 3 === 0 || G.bcaDemo)) updateBCA(P, { l: P.blink === -1 && !P.hazard, r: P.blink === 1 && !P.hazard });
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(overlay, overlayCam);
    renderer.autoClear = true;
  }
}
// 👨‍👦 화면 나누기: 왼쪽 1P · 오른쪽 2P (효과 · 거울 없이 가볍게)
function renderDuo(M) {
  const w = innerWidth, h = innerHeight, hw = Math.floor(w / 2);
  const a0 = camera.aspect;
  view.world(null, null, PERF.pr, (rt) => {
  const half = (x, ww) => { const k = PERF.pr; rt.scissorTest = true; rt.viewport.set(Math.floor(x * k), 0, Math.floor(ww * k), rt.height); rt.scissor.copy(rt.viewport); renderer.setRenderTarget(rt); };
  camera.aspect = hw / h; camera.updateProjectionMatrix();
  half(0, hw); renderer.render(scene, camera);
  M.cam.aspect = (w - hw) / h; M.cam.fov = camera.fov; M.cam.far = camera.far; M.cam.updateProjectionMatrix();
  half(hw, w - hw); renderer.render(scene, M.cam);
  });
  camera.aspect = a0; camera.updateProjectionMatrix();
}
// 도장 쾅! 효과
function stampFx(s, n, N) {
  const d = document.createElement('div'); d.className = 'stamp-fx';
  d.innerHTML = `<div class="seal">${s.icon}</div><b>${s.name}</b><small>명소 도장 ${n} / ${N} · +300만원</small>`;
  document.body.appendChild(d); setTimeout(() => d.remove(), 3200);
  audio.tone && (audio.tone(500, 0.08, 'square', 0.06), audio.tone(700, 0.25, 'triangle', 0.06, 0.08));
}
// 하늘을 비추는 반사 (차 도장 · 유리에 진짜 하늘과 노을이 비치게) — 시간 · 날씨가 바뀌면 다시 만들어요
const skyEnvS = { t: 99, hour: -9, w: '', rt: null, scene: null, pm: null };
function skyEnv(dt) {
  if (Q === 'low' || !env || !env.sky) return;
  skyEnvS.t += dt;
  if (skyEnvS.t < 6 || (Math.abs(env.hour - skyEnvS.hour) < 0.2 && env.weather === skyEnvS.w)) return;
  skyEnvS.t = 0; skyEnvS.hour = env.hour; skyEnvS.w = env.weather;
  if (!skyEnvS.scene) {
    const sc = new THREE.Scene(); sc.userData.noWarp = true;
    sc.add(new THREE.Mesh(env.sky.geometry, env.sky.material));
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(440, 24), new THREE.MeshBasicMaterial({ color: 0x55584f }));
    gnd.rotation.x = -Math.PI / 2; gnd.position.y = -12; sc.add(gnd); skyEnvS.gnd = gnd;
    skyEnvS.scene = sc; skyEnvS.pm = new THREE.PMREMGenerator(renderer);
  }
  skyEnvS.gnd.material.color.setRGB(0.3, 0.31, 0.28).multiplyScalar(0.25 + 0.75 * env.dayF);
  const old = skyEnvS.rt;
  skyEnvS.rt = skyEnvS.pm.fromScene(skyEnvS.scene, 0.02, 1, 1000);
  applyEnv(skyEnvS.rt.texture);
  if (old) old.dispose();
}
// 화면 효과 (블룸 · 색감 · 비네트): 높음 품질에서, 설정으로 끄고 켤 수 있어요 (폰은 기본 끔)
let post = null;
function fxOn() { const f = S.settings.fx; return Q === 'high' && (f === undefined ? !isTouch : !!f); }
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  layoutMirrors();
});

// ===================== HUD =====================
const speedo = $('#speedo'), sg = speedo.getContext('2d');
const SPD_SC = Math.max(2, Math.min(3, Math.ceil(devicePixelRatio || 1))); speedo.width = 300 * SPD_SC; speedo.height = 230 * SPD_SC; // 화면 픽셀에 맞춰 선명하게 (태블릿에서 흐릿하던 문제)
const mini = $('#minimap'), mg0 = mini.getContext('2d');
// ⛰️ 해발 높이 · 오르막/내리막 (광주 실제 고도) — 길 이름 옆에 작게
function altTxt() {
  if (!WARP.on || !G.P) return '';
  const sm = G.P.sim, alt = altitudeAt(sm.x, sm.z); if (alt == null) return '';
  const sl = Math.round((sm.slope || 0) * 100);
  return ` · ⛰️ ${Math.round(alt)}m${sl >= 2 ? ` ↗${sl}%` : sl <= -2 ? ` ↘${-sl}%` : ''}`;
}
function updateRoadHud() {
  const r = G.road;
  kbChip();
  const lim = $('#limit'), rn = $('#roadName');
  if (r && r.name) {
    lim.textContent = r.limit; lim.classList.remove('hidden');
    const jl = r.link ? jamOf(r.link.edge, env.hour, new Date().getDay()) : 0;
    const jt = jl > 0.62 ? ' · <span class="jam hv">🔴 정체</span>' : jl > 0.42 ? ' · <span class="jam md">🟠 서행</span>' : '';
    rn.innerHTML = `<b>${r.name}</b><small>${r.type}${r.link && r.lane >= 0 && r.link.n > 1 ? ` · ${r.lane + 1}차로${r.link.bus && r.lane === r.link.n - 1 ? ' (버스전용)' : ''}${r.link.cbus && r.lane === 0 ? ' (중앙버스전용)' : ''}` : ''}${jt}${altTxt()}</small>`;
    // 막히는 길에 들어오면 한 번 알려줘요 (출근 · 퇴근길)
    if (jl > 0.55 && G.jamRoad !== r.name && (G.jamT || 0) < G.simT) { G.jamRoad = r.name; G.jamT = G.simT + 90; const h = env.hour; toast(`🚦 ${h < 12 ? '출근길' : h < 16 ? '낮' : '퇴근길'} 정체 — <b>${r.name}</b> 가다 서다 해요${G.P.spec.type === 'bus' ? ' · 버스전용차로를 이용해요' : ''}`, 'info', 3200); }
  } else { lim.classList.add('hidden'); rn.innerHTML = ''; }
}
// 🌧️ 앞유리 빗방울 (실제 유리처럼):
//  ① 잔물방울이 유리에 촘촘히 맺혀 뿌옇게 쌓이고 (물막 층 — 따로 그려 두고 한 장으로 찍음)
//  ② 큰 방울은 주변 물을 모아 커지다가 무거워지면 주르륵 흘러내리며 지나간 자리에 맑은 줄이 남고
//  ③ 빨리 달리면 바람에 밀려 위 · 옆으로 기어 올라가고
//  ④ 와이퍼가 지나간 자리는 싹 닦였다가 다시 맺혀요
//  ⑤ 방울마다 바깥 풍경이 거꾸로 비쳐요 (위는 어두운 땅, 아래는 밝은 하늘 — 진짜 물방울 렌즈)
const rainCv = document.createElement('canvas'); rainCv.id = 'rainglass'; document.body.insertBefore(rainCv, dashHi);
const RG = { drops: [], lastF: 0, spr: null, sprKey: '', micro: null, film: null, fg: null, w: 0, h: 0, on: false, acc: 0, accM: 0, evap: 0, fr: 0, wet: 0 };
function rainSprites(day, lit) {
  // 큰 방울 렌즈 (64px): 거꾸로 비친 풍경 + 어두운 테두리 + 아래쪽 밝은 띠 + 반짝임
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const sky = mixc([26, 32, 46], [214, 226, 238], day), gnd = mixc([6, 8, 11], [52, 58, 64], day);
  g.save(); g.beginPath(); g.arc(32, 32, 27, 0, Math.PI * 2); g.clip();
  const lg = g.createLinearGradient(0, 5, 0, 59);
  lg.addColorStop(0, `rgba(${gnd},0.62)`); lg.addColorStop(0.42, `rgba(${gnd},0.4)`); lg.addColorStop(0.6, `rgba(${sky},0.5)`); lg.addColorStop(1, `rgba(${sky},0.9)`);
  g.fillStyle = lg; g.fillRect(0, 0, 64, 64);
  const rg = g.createRadialGradient(32, 32, 15, 32, 32, 27);
  rg.addColorStop(0, 'rgba(8,11,15,0)'); rg.addColorStop(0.78, 'rgba(8,11,15,0.1)'); rg.addColorStop(1, 'rgba(8,11,15,0.72)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = `rgba(255,255,255,${0.35 + 0.4 * day})`; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(32, 32, 22, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); // 아래 밝은 띠 (빛이 모이는 곳)
  g.restore();
  g.fillStyle = `rgba(255,255,255,${0.55 + 0.3 * day})`; g.beginPath(); g.ellipse(23, 20, 4.2, 2.6, -0.6, 0, Math.PI * 2); g.fill();
  if (lit) { g.fillStyle = 'rgba(255,214,150,0.85)'; g.beginPath(); g.arc(40, 41, 2.4, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,120,90,0.6)'; g.beginPath(); g.arc(27, 43, 1.6, 0, Math.PI * 2); g.fill(); } // 밤: 가로등 · 차 불빛이 방울에 맺힘
  // 잔물방울 (12px)
  const m = document.createElement('canvas'); m.width = m.height = 12; const q = m.getContext('2d');
  const mg = q.createRadialGradient(6, 7, 0.5, 6, 6, 5.4);
  mg.addColorStop(0, `rgba(${sky},${0.34 + 0.22 * day})`); mg.addColorStop(0.55, `rgba(${mixc(gnd, sky, 0.45)},0.34)`); mg.addColorStop(0.9, 'rgba(8,11,15,0.42)'); mg.addColorStop(1, 'rgba(8,11,15,0)');
  q.fillStyle = mg; q.beginPath(); q.arc(6, 6, 5.4, 0, Math.PI * 2); q.fill();
  q.fillStyle = `rgba(255,255,255,${0.5 + 0.3 * day})`; q.beginPath(); q.arc(4.4, 4.2, 0.9, 0, Math.PI * 2); q.fill();
  return [c, m];
}
function rainGlass(dt, camName) {
  const P = G.P, rain = env && env.w ? env.w.rain || 0 : 0;
  const inside = !P.onFoot && (camName === 'driver' || camName === 'interior') && G.state === 'play';
  const show = inside && (rain > 0 || RG.drops.length > 0 || RG.wet > 0.02);
  if (!show) { if (RG.on) { RG.on = false; rainCv.style.display = 'none'; RG.drops.length = 0; RG.wet = 0; if (RG.fg) RG.fg.clearRect(0, 0, RG.w, RG.h); } return; }
  if (!RG.on) { RG.on = true; rainCv.style.display = 'block'; }
  const sc = LITE ? 0.5 : 0.7, W2 = Math.round(innerWidth * sc), H2 = Math.round(innerHeight * sc), k = W2 / 640;
  if (RG.w !== W2 || RG.h !== H2 || !RG.film) {
    rainCv.width = RG.w = W2; rainCv.height = RG.h = H2;
    RG.film = document.createElement('canvas'); RG.film.width = W2; RG.film.height = H2; RG.fg = RG.film.getContext('2d'); RG.drops.length = 0;
  }
  const day = env.dayF == null ? 1 : env.dayF, key = Math.round(day * 5) + (day < 0.35 ? 'n' : '');
  if (RG.sprKey !== key) { RG.sprKey = key; [RG.spr, RG.micro] = rainSprites(day, day < 0.35); }
  const sim = P.sim, kmh = Math.abs(sim.kmh || 0), bus = P.spec.type === 'bus', glassB = H2 * (bus ? 0.6 : 0.55); // 유리 아래 끝 (계기판 위)
  const roofed = G.road && (G.road.tunnel || G.road.under); // 터널 · 고가 밑은 안 맞아요
  const fg = RG.fg, MAXD = LITE ? 70 : 130, wet = rain > 0 && !roofed;
  RG.fr++;
  RG.wet = wet ? Math.min(1, RG.wet + dt * 0.5 * rain) : Math.max(0, RG.wet - dt * 0.12);
  // ① 잔물방울: 물막 층에 조금씩 찍어 쌓기 (빨리 달리면 덜 맺힘) + 천천히 마름
  if (wet) {
    RG.accM += dt * rain * (LITE ? 150 : 260) / (1 + kmh / 90);
    let n = Math.min(LITE ? 14 : 24, Math.floor(RG.accM)); RG.accM -= n; if (RG.accM > 40) RG.accM = 0;
    while (n-- > 0) { const r = (1.1 + Math.random() * Math.random() * 3.2) * k; fg.globalAlpha = 0.55 + Math.random() * 0.45; fg.drawImage(RG.micro, Math.random() * W2 - r, Math.random() * glassB - r, r * 2, r * 2); }
    fg.globalAlpha = 1;
  }
  RG.evap += dt;
  if (RG.evap > (wet ? 0.7 : 0.25)) { RG.evap = 0; fg.globalCompositeOperation = 'destination-out'; fg.fillStyle = `rgba(0,0,0,${wet ? 0.035 + kmh / 3000 : 0.08})`; fg.fillRect(0, 0, W2, glassB + 4); fg.globalCompositeOperation = 'source-over'; }
  // ② 새 큰 방울
  if (wet) {
    RG.acc += dt * rain * (9 + kmh * 0.16) * (LITE ? 0.8 : 1);
    while (RG.acc >= 1) { RG.acc -= 1; if (RG.drops.length < MAXD) RG.drops.push({ x: Math.random() * W2, y: Math.random() * glassB, r: (2.4 + Math.random() * Math.random() * 5.5) * k, a: 0, vy: 0, vx: 0, hold: Math.random() * 2.5, wob: Math.random() * 6.28, ly: -1 }); }
  }
  // ③ 움직임: 무거우면 주르륵 (붙었다 미끄러졌다), 빠르면 바람에 위 · 바깥으로
  const wind = Math.max(0, kmh - 30) * 1.05 * k, cx = W2 / 2, heavy = 4.6 * k, D = RG.drops;
  fg.globalCompositeOperation = 'destination-out'; fg.lineCap = 'round'; fg.strokeStyle = 'rgba(0,0,0,0.9)';
  for (const d of D) {
    d.a = Math.min(1, d.a + dt * 5);
    const ox = d.x, oy = d.y;
    if (wind > 0) { // 달리는 중: 위로 기어오름 (큰 방울이 더 빨리)
      const sp = wind * (0.25 + d.r / (9 * k)); d.vy = lerp(d.vy, -sp, dt * 3); d.vx = lerp(d.vx, (d.x - cx) / W2 * sp * 0.9, dt * 3);
    } else if (d.r > heavy) {
      if (d.hold > 0) { d.hold -= dt; d.vy *= 0.8; } else { d.vy = Math.min(150 * k, d.vy + dt * (90 + d.r * 22) * k); if (Math.random() < dt * 0.9) d.hold = 0.15 + Math.random() * 0.7; } // 붙었다가 다시 미끄러짐
      d.wob += dt * 5; d.vx = Math.sin(d.wob) * 7 * k * Math.min(1, d.vy / (40 * k));
    } else { d.vy *= 0.9; d.vx *= 0.9; if (wet && Math.random() < dt * 0.25) d.r += 0.25 * k; } // 작은 방울: 가만히 있다가 비를 맞아 조금씩 커짐
    d.x += d.vx * dt; d.y += d.vy * dt;
    const mv = Math.abs(d.y - oy) + Math.abs(d.x - ox);
    if (mv > 0.4) { // 지나간 자리의 잔물방울을 쓸어 모음 → 맑은 줄 + 점점 커짐 (흘러내리면서 뒤에 작은 방울을 떨굼)
      fg.lineWidth = d.r * 1.5; fg.beginPath(); fg.moveTo(ox, oy); fg.lineTo(d.x, d.y); fg.stroke();
      d.r = Math.min(11 * k, d.r + mv * 0.004 * RG.wet);
      if (d.vy > 20 * k && Math.random() < mv * 0.02) { d.r *= 0.985; d.bead = 1; }
    }
  }
  fg.globalCompositeOperation = 'source-over';
  for (const d of D) if (d.bead) { d.bead = 0; const r = (0.9 + Math.random() * 1.4) * k; fg.drawImage(RG.micro, d.x - r + (Math.random() - 0.5) * 2, d.y - d.r - r * 2, r * 2, r * 2); }
  // 방울끼리 닿으면 합쳐져요 (큰 쪽이 먹음)
  if (RG.fr % (LITE ? 3 : 2) === 0) {
    for (let i = 0; i < D.length; i++) { const p = D[i]; if (p.dead || p.r < heavy * 0.7) continue;
      for (let j = 0; j < D.length; j++) { const q = D[j]; if (i === j || q.dead || q.r > p.r) continue; const dx = p.x - q.x, dy = p.y - q.y, rr = (p.r + q.r) * 0.8; if (dx * dx + dy * dy < rr * rr) { p.r = Math.min(11 * k, Math.sqrt(p.r * p.r + q.r * q.r)); q.dead = 1; p.hold = 0; } } }
  }
  // ④ 와이퍼: 피벗 두 개(왼쪽 · 가운데)에서 쓸고 지나간 부채꼴을 닦음 (f: 0 누운 자리 → 1 끝까지)
  const f = P.wiper ? 0.5 - 0.5 * Math.cos(P.wiperPh) : 0;
  const piv = [[W2 * 0.16, glassB + H2 * 0.08], [W2 * 0.6, glassB + H2 * 0.08]], WR = W2 * 0.5;
  if (P.wiper && Math.abs(f - RG.lastF) > 1e-4) {
    const a0 = Math.min(f, RG.lastF) * 1.35 - 0.05, a1 = Math.max(f, RG.lastF) * 1.35 + 0.05;
    fg.globalCompositeOperation = 'destination-out'; fg.fillStyle = 'rgba(0,0,0,0.94)';
    for (const [px, py] of piv) { fg.beginPath(); fg.moveTo(px, py); fg.arc(px, py, WR, -a1, -a0); fg.closePath(); fg.fill(); }
    fg.globalCompositeOperation = 'source-over';
    // 고무날이 밀고 간 자리에 얇은 물줄 (닦인 직후 번들거림)
    if (wet && !LITE) { fg.strokeStyle = 'rgba(200,214,228,0.10)'; fg.lineWidth = 1; for (const [px, py] of piv) for (let q = 0; q < 3; q++) { const rr = WR * (0.3 + Math.random() * 0.68); fg.beginPath(); fg.arc(px, py, rr, -a1, -a0); fg.stroke(); } }
    for (const d of D) for (const [px, py] of piv) { const dx = d.x - px, dy = py - d.y, rr = Math.hypot(dx, dy), th = Math.atan2(dy, dx); if (rr < WR && th >= a0 && th <= a1) d.dead = 1; }
  }
  RG.lastF = f;
  RG.drops = D.filter((d) => !d.dead && d.y > -12 && d.y < glassB + 4 && d.x > -12 && d.x < W2 + 12);
  if (!wet && RG.fr % 20 === 0) for (const d of RG.drops) { d.r *= 0.97; if (d.r < 1.2 * k) d.dead = 1; } // 비가 그치면 천천히 마름
  // 그리기
  const g = rainCv.getContext('2d');
  g.clearRect(0, 0, W2, H2);
  g.save(); g.beginPath(); g.rect(0, 0, W2, glassB); g.clip();
  g.drawImage(RG.film, 0, 0);
  for (const d of RG.drops) {
    g.globalAlpha = d.a;
    const st = Math.min(1.9, 1 + Math.abs(d.vy) / (70 * k)); // 흐르는 방울은 길쭉하게
    if (st > 1.08) { const hh = d.r * st; g.drawImage(RG.spr, d.x - d.r, d.y - (d.vy > 0 ? hh * 2 - d.r : d.r), d.r * 2, hh * 2); }
    else g.drawImage(RG.spr, d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
  }
  g.restore(); g.globalAlpha = 1;
  // 와이퍼 날 (화면에도 지나가는 게 보이게)
  if (P.wiper && f > 0.01) {
    g.strokeStyle = 'rgba(12,13,15,0.95)'; g.lineWidth = Math.max(4, W2 * 0.013); g.lineCap = 'round';
    for (const [px, py] of piv) { const th = f * 1.35, L = W2 * 0.47; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(th) * L, py - Math.sin(th) * L); g.stroke(); }
  }
}
function updateHud(dt) {
  const P = G.P, sim = P.sim;
  if (G.frame % 10 === 0) {
    if (adminInf() && S.money < 1e12) S.money = 1e13; // 관리자: 써도 줄지 않게 계속 채워요
    $('#money').textContent = moneyTxt();
    const h = clockH(env.hour); // 늘 지금 실제 시각 (첫차 · 막차 놀이만 게임 시각)
    $('#clock').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')} ${env.timeLabel()} · ${{ clear: '☀️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', snow: '❄️', fog: '🌫️' }[env.weather]} ${env.weatherName}`;
    const st = [];
    const blinkOn = (G.simT % 0.75) < 0.4;
    st.push(`<i class="${(P.blink === -1 || P.hazard) && blinkOn ? 'on g' : ''}">◀</i>`);
    st.push(`<i class="${P.lights ? 'on b' : ''}">💡</i>`);
    st.push(`<i class="${P.wiper ? 'on' : ''}">🌧️${['', 'ⁱ', '¹', '²'][P.wiper]}</i>`);
    if (P.obj.doors.length) { st.push(`<i class="${P.obj.doors[0].t > 0.05 ? 'on o' : ''}">앞문</i>`); if (P.obj.doors[1]) st.push(`<i class="${P.obj.doors[1].t > 0.05 ? 'on o' : ''}">뒷문</i>`); }
    st.push(`<i class="${key('Space') ? 'on r' : ''}">P</i>`);
    st.push(`<i class="${P.hazard ? 'on r' : ''}">▲</i>`);
    st.push(`<i class="${(P.blink === 1 || P.hazard) && blinkOn ? 'on g' : ''}">▶</i>`);
    const html = st.join('');
    if ($('#status').innerHTML !== html) $('#status').innerHTML = html;
  }
  // 속도계
  const w = 300, h = 230;
  sg.setTransform(SPD_SC, 0, 0, SPD_SC, 0, 0); sg.clearRect(0, 0, w, h);
  const kmh = sim.kmh, max = P.spec.type === 'bus' ? 120 : 260;
  const cx = w / 2, cy = h * 0.62, r = h * 0.48;
  sg.lineWidth = 16; sg.lineCap = 'round';
  sg.strokeStyle = 'rgba(255,255,255,0.12)'; sg.beginPath(); sg.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2); sg.stroke();
  const lim = G.road?.limit || 999;
  sg.strokeStyle = kmh > lim + 10 ? '#ff4d3d' : '#36d1c4';
  sg.beginPath(); sg.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * clamp(kmh / max, 0, 1)); sg.stroke();
  if (lim < 999) { const a = Math.PI * 0.8 + Math.PI * 1.4 * clamp(lim / max, 0, 1); sg.strokeStyle = '#ff4d3d'; sg.lineWidth = 4; sg.beginPath(); sg.arc(cx, cy, r + 14, a - 0.02, a + 0.02); sg.stroke(); }
  sg.fillStyle = '#fff'; sg.textAlign = 'center'; sg.font = '800 76px "Noto Sans KR", sans-serif';
  sg.fillText(Math.round(kmh), cx, cy + 8);
  sg.font = '600 22px "Noto Sans KR", sans-serif'; sg.fillStyle = '#9fb3c0'; sg.fillText('km/h', cx, cy + 40);
  const gear = !P.engine ? 'OFF' : sim.manual ? (sim.mg === -1 ? 'R' : sim.mg === 0 ? 'N' : sim.mg + '단') : P.gearMode !== 'auto' ? P.gearMode : sim.gear === 'R' ? 'R' : sim.kmh < 0.3 && G.thrIn < 0.05 ? (key('Space') || P.park ? 'P' : 'N') : P.spec.ev ? 'D' : 'D' + sim.gearN;
  const camN = CAMS[G.camMode][0];
  // 운전석 시점엔 계기판이 보이니까 앞유리 가운데 큰 속도 글씨는 빼요 (앞을 가려서)
  const hs = $('#hudspeed'), showHs = !P.onFoot && showPads && camN !== 'driver' && (camN !== 'interior' || S.settings.hudSimple !== false) && camN !== 'svm'; // 실내 시점: 계기판이 안 보이니 작은 속도 알약은 보여 줘요
  hs.classList.toggle('hidden', !showHs);
  if (showHs) { hs.firstChild.textContent = Math.round(kmh); $('#hudgear').textContent = gear; }
  if (G.frame % 10 === 0 || ((P.blink || P.hazard) && G.frame % 3 === 0)) {
    const bo = (G.simT % 0.75) < 0.4;
    const on = { scc: autod.mode === 1, auto: autod.mode === 2, key: P.engine, park: P.park, lights: P.lights, wiper: P.wiper > 0, cabin: P.cabin, door0: P.obj.doors[0]?.target > 0, door1: P.obj.doors[1]?.target > 0, blinkL: (P.blink === -1 || P.hazard) && bo, hazard: P.hazard, blinkR: (P.blink === 1 || P.hazard) && bo, mirror: G.mirrorsOn, ret: !!P.retarder };
    $('#btn-scc').classList.toggle('on', autod.mode === 1); $('#btn-auto').classList.toggle('on', autod.mode === 2);
    document.querySelectorAll('#ctrlbar [data-act], #blinkpad [data-act]').forEach((b) => { b.classList.toggle('on', !!on[b.dataset.act]); if (b.classList.contains('busonly')) b.style.display = P.obj.doors.length ? '' : 'none'; else if (b.classList.contains('retonly')) b.style.display = P.spec.type === 'bus' && !P.spec.ev ? '' : 'none'; });
    const eff = P.gearMode !== 'auto' ? P.gearMode : (P.park || key('Space')) && sim.kmh < 0.5 ? 'P' : sim.gear === 'R' ? 'R' : sim.kmh < 0.3 && G.thrIn < 0.05 ? 'N' : 'D';
    document.querySelectorAll('#gearsel [data-g]').forEach((b) => b.classList.toggle('sel', b.dataset.g === eff || (b.dataset.g === 'auto' && P.gearMode === 'auto')));
  }
  sg.font = '900 40px "Noto Sans KR", sans-serif'; sg.fillStyle = gear === 'R' ? '#ffb21a' : '#fff'; sg.fillText(gear, cx, cy - 66);
  // rpm / 연료
  const rp = P.spec.ev ? Math.max(0, G.thrIn) : sim.rpm / sim.redline;
  const bx = 70, bw = 220; // 글씨(왼쪽)와 막대가 겹치지 않게
  sg.fillStyle = 'rgba(255,255,255,0.12)'; sg.fillRect(bx, h - 34, bw, 10);
  sg.fillStyle = P.spec.ev ? '#4aa3ff' : rp > 0.9 ? '#ff4d3d' : '#ffb21a'; sg.fillRect(bx, h - 34, bw * clamp(rp, 0, 1), 10);
  sg.fillStyle = 'rgba(255,255,255,0.12)'; sg.fillRect(bx, h - 18, bw, 10);
  sg.fillStyle = P.own.fuel < 15 ? '#ff4d3d' : '#2ee06a'; sg.fillRect(bx, h - 18, bw * clamp(P.own.fuel / 100, 0, 1), 10);
  sg.font = '700 15px "Noto Sans KR", sans-serif'; sg.fillStyle = '#9fb3c0'; sg.textAlign = 'right';
  sg.fillText(P.spec.ev ? '출력' : 'RPM', bx - 8, h - 24); sg.fillText(P.spec.ev ? '배터리' : '연료', bx - 8, h - 8);
  // 미니맵
  {
    const bn = busNavOn(), hb = document.body.classList;
    if (hb.contains('tabnav') !== bn || G.lmAd !== autod.on || G.lmBt !== busTab()) { G.lmAd = autod.on; G.lmBt = busTab(); hb.toggle('tabnav', bn); G.scRect = null; layoutMirrors(); }
    const tb = P.obj && P.obj.tablet; if (tb && tb.mmat && G.frame % 30 === 1) { const v = 1 - 0.3 * env.nightF; tb.mmat.color.setScalar(v); tb.mat.color.setScalar(1 - 0.12 * env.nightF); } // 밤에는 눈부시지 않게
    if (bn) { if (G.frame % (Q === 'low' ? 6 : 3) === (Q === 'low' ? 3 : 1)) drawBusNav(); } // 화면 위 지도는 안 그려요 (그만큼 가벼움)
    else { if (G.frame % (LITE ? 3 : 2) === 0) drawMinimap(); if (tb && tb.mg && !P.onFoot && G.frame % 40 === 21) drawBusNav(); }
  }
  if (G.bigMap && (G.bigMapNow || G.frame % 10 === 0)) {
    G.bigMapNow = false;
    const bm = $('#bigmap-canvas');
    const pp = app.playerPose();
    const city = cityAt(pp.x, pp.z);
    const v = city ? mapView(bm, undefined, undefined, 0, cityBox(city)) : mapView(bm, pp.x, pp.z, 0.03);
    const mm = G.mission?.minimap?.();
    const busesOnMap = traffic.cars.filter((a) => a.active && a.isBus).map((a) => ({ x: a.x, z: a.z, color: a.R ? a.R.color : '#4bb048', r: 3.5 }));
    drawCityMap(bm, v, { player: pp, names: true, subway: city || true, buses: busesOnMap, routes: mm && mm.path ? [{ route: { links: mm.path, stops: mm.stops || [] }, color: mm.color, width: 4 }] : null, routeStops: true });
    if (nav.active) nav.drawMap(bm.getContext('2d'), v.X, v.Y);
  }
}
// ---- 미션 자동 내비 (버스: 다음 정류장까지 노선 그대로 · 체크포인트 · 주차칸) ----
function busRoutePlan(m, from) {
  const R = m.route, st = m.stop;
  // 🅿️ 차고지 마당 안에서는 버스가 서 있는 방향이 아니라 '문에서 이어지는 찻길'부터 길을 찾아요 (서 있는 방향의 맞은편 길로 잡으면 노선을 한 바퀴 도는 길이 나와요 — 71번은 132m 앞 첫 정류장을 25km로 안내했어요)
  { const y = m.idx === 0 && m.depot && m.depot.yard, L = y && y.L;
    if (L) { const lat = (from.x - L.from.x) * L.right.x + (from.z - L.from.z) * L.right.z, s = (from.x - L.from.x) * L.dir.x + (from.z - L.from.z) * L.dir.z;
      if (lat > L.edge.hw + 1.5 && lat < 90 && Math.abs(s - y.gateS) < 120) { const p = lanePos(L, L.n - 1, clamp(y.gateS + 10, (L.s0 || 0) + 1, (L.s1 ?? L.len) - 1)); from = { x: p.x, z: p.z, heading: L.heading }; } } }
  const sl = nav.startLinkAt(from.x, from.z, from.heading);
  const gi = R.links.indexOf(st.link);
  const dest = { name: st.name + ' 정류장', x: st.door.x, z: st.door.z, link: st.link, ls: st.s };
  if (sl && gi >= 0) {
    const n = R.links.length;
    let bestK = -1, bestD = 1e9;
    R.links.forEach((L, k) => { if (L === sl.L) { let d = (gi - k + n) % n; if (d === 0 && sl.s > st.s - 2) d = n; if (d < bestD) { bestD = d; bestK = k; } } });
    // (끝과 처음이 멀리(125m 넘게) 떨어진 노선에서 '끝 → 처음'으로 건너뛰는 길은 없어요: 그럴 땐 진짜 길을 찾아요. 가까우면 종점에서 크게 돌아 나와요)
    if (bestK >= 0 && bestD < n && !(bestK + bestD >= n && Math.hypot(R.links[n - 1].to.x - R.links[0].from.x, R.links[n - 1].to.z - R.links[0].from.z) > 125)) {
      const links = [];
      for (let k = 0; k <= bestD; k++) links.push(R.links[(bestK + k) % n]);
      const r = nav.planAlong(links, sl.s, st.s, dest);
      // 노선 순서대로 가면 턱없이 먼데(노선을 거의 한 바퀴) 바로 가는 길이 있으면 그 길로: 차고지에서 첫 정류장으로 가다 노선 뒤쪽 길을 밟았을 때 (46번은 첫 정류장을 두고 54km를 돌았어요)
      if (r && r.total > 3000 && bestD > 8) { const f = nav.plan(from, dest, 'fast'); if (f && f.total * 3 + 1000 < r.total) return f; }
      return r;
    }
  }
  return nav.plan(from, dest, 'fast');
}
function missionNav() {
  const m = G.mission;
  if (!m || S.settings.navAuto === false) return;
  if (nav.active && !nav.auto) return;
  let key = null, dest = null, routeFn = null;
  if (m instanceof BusRouteMission && !m.done && m.home) {
    key = 'bus:home' + (m.home.term ? ':' + Math.round(m.home.spawn.x) + ',' + Math.round(m.home.spawn.z) : ''); dest = { name: m.home.name, x: m.home.spawn.x, z: m.home.spawn.z, icon: '🅿️', auto: true, precise: !!m.home.term, ...(m.home.yard ? { link: m.home.yard.L, ls: clamp(m.home.yard.gateS, m.home.yard.L.s0 + 3, m.home.yard.L.s1 - 3) } : m.home.term && m.home.L ? { link: m.home.L, ls: m.home.s } : {}) };
  } else if (m instanceof BusRouteMission && !m.done) {
    const st = m.stop; key = 'bus:' + m.idx;
    dest = { name: st.name + ' 정류장', x: st.door.x, z: st.door.z, icon: '🚏', auto: true, link: st.link, ls: st.s };
    routeFn = (from) => busRoutePlan(m, from);
  } else if (m instanceof CheckpointMission && !m.done && m.cps && m.cps[m.idx]) {
    const cp = m.cps[m.idx]; key = 'cp:' + m.kind + m.idx;
    dest = { name: cp.name || '체크포인트', x: cp.x, z: cp.z, hwy: true, auto: true };
  } else if (m instanceof ParkingMission && !m.done && m.spot && m.kind !== 'ug') {
    key = 'park'; dest = { name: '주차할 곳', x: m.spot.x, z: m.spot.z, auto: true };
  }
  else if (m.navTarget && !m.done) { const t = m.navTarget(); if (t) { key = t.key; dest = { ...t.dest, auto: true }; } }
  if (!key) { if (nav.auto) nav.stop(true); G.navKey = null; return; }
  // 차고지 근처에서 안내가 일찍 끝났는데 아직 못 들어갔으면 다시 안내 (자율주행이 길을 잃고 동네를 빙빙 돌지 않게)
  if (key === G.navKey && key.startsWith('bus:home') && !nav.active && G.frame % 120 === 0 && !autod.yard) G.navKey = null;
  if (key.startsWith('bus:') && nav.route && nav.route !== G.navR) { G.navR = nav.route; if (m.home || nav.route.links.some((L) => !m.route.links.includes(L))) try { clearParked(nav.route.links); const T = busTurns(nav.route && nav.route.links); clearAlong(T, 2.7, 2.1); trimBld(T); clearAlong(hairpins(nav.route && nav.route.links), 5.5, 5);
      // 차 한 대 폭의 좁은 일방 샛길(폭 6m 안)은 길가에 바짝 선 가로등 · 가로수도 치워요 (버스 옆구리가 스쳐요: 60번이 터미널 차고지로 가는 내방로에서 기둥을 받았어요)
      const NL = []; for (const L of nav.route.links) if (L.edge.hw < 3.2 && L.len > 8 && !(L.edge.elevated || L.edge.ramp)) { const ln = []; for (let q = L.s0; q < L.s1; q += 6) ln.push(lanePos(L, 0, q)); ln.push(lanePos(L, 0, L.s1)); NL.push(ln); }
      if (NL.length) clearAlong(NL, 2.6, 3.3, false, 3.9); } catch (e) { console.warn('길 모퉁이', e); } } // 차고지 가는 길 · 다시 찾은 길 모퉁이도 노선처럼 치워요
  if (key === G.navKey) return;
  G.navKey = key;
  dest.routeFn = routeFn;
  const pose = app.playerPose();
  const r = routeFn ? routeFn(pose) : null;
  nav.start(dest, pose, 'fast', { auto: true, silent: true, route: r || undefined });
}
// ---- 내비 HUD ----
let lastNavHtml = '';
// 헤드업 디스플레이 (옵션) — 운전석 시점에서 앞유리에 표시
let lastHudProj = '';
const _hp = new THREE.Vector3();
function updateHudProj(info) {
  const P = G.P, el = $('#hudproj');
  const camName = CAMS[G.camMode][0];
  const isBusH = P.spec.type === 'bus' && !!(G.mission && G.mission.route);
  // 버스 운행 중엔 화면을 줄이고 필요한 것만 앞유리 HUD에 간단히 (다음 정류장 · 속도 · 제한속도 · 벨 · 배차)
  const on = !P.onFoot && ((isBusH && S.settings.hudSimple === false) || (P.spec.type !== 'bus' && hasOpt(P.own, 'hud'))) && camName === 'driver' && !(transit && transit.riding); // 간단 화면: 버스는 길 위에 글자를 띄우지 않고 위쪽 안내판 하나로
  document.body.classList.toggle('bushud', on && isBusH);
  const rec = !P.onFoot && P.spec.type !== 'bus' && hasOpt(P.own, 'bcam');
  const re = $('#recdot'); if (re.classList.contains('hidden') === rec) re.classList.toggle('hidden', !rec);
  if (document.body.classList.contains('hudproj-on') !== on) document.body.classList.toggle('hudproj-on', on);
  if (!on) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); lastHudProj = ''; return; }
  el.classList.remove('hidden');
  // 앞유리에 붙은 것처럼: 운전석 눈 앞 (차 방향 기준) 지점을 화면에 투영
  {
    const sim = P.sim, s = Math.sin(sim.heading), c = Math.cos(sim.heading);
    const ahead = P.spec.type === 'bus' ? 2.0 : 2.6, drop = P.spec.type === 'bus' ? 0.3 : 0.2; // AR 화살표와 겹치지 않게 보닛 바로 위
    _hp.set(camera.position.x + s * ahead, camera.position.y - drop, camera.position.z + c * ahead).project(camera);
    const inView = _hp.z < 1 && Math.abs(_hp.x) < 1.1 && Math.abs(_hp.y) < 1.1;
    el.style.left = ((_hp.x + 1) / 2 * 100).toFixed(2) + '%';
    el.style.top = ((1 - _hp.y) / 2 * 100).toFixed(2) + '%';
    el.style.opacity = inView ? '' : '0';
  }
  const kmh = Math.round(Math.abs(P.sim.kmh)), lim = G.road && G.road.limit;
  const over = lim && kmh > lim + 3;
  let navh = '', lanes = '';
  if (info) {
    const m = info.m, t = m.toHwy || m.offHwy ? (m.t === 'S' ? 'R' : m.t) : m.t;
    const dTxt = fmtDist(info.dNext), num = dTxt.replace(/[^0-9.]/g, ''), unit = dTxt.replace(/[0-9.]/g, '').trim();
    const word = m.t === 'G' ? '목적지' : m.toHwy ? '고속도로 진입' : m.offHwy ? '출구' : TURN_WORD[m.t];
    const prog = Math.round(clamp(1 - info.dNext / 300, 0, 1) * 100);
    navh = `<div class="hp-nav ${info.dNext < 120 ? 'soon' : ''}">${arrowSVG(t)}<div class="hp-nt"><b>${num}<small>${unit}</small></b><i>${word}${m.road && m.t !== 'G' ? ' · ' + m.road : ''}</i><u style="width:${prog}%"></u></div></div>`;
    if (info.lanes && info.dNext < 400) lanes = `<div class="hp-lanes">${info.lanes.map((l) => `<span class="${l.rec ? 'on' : ''}">${l.arr.includes('L') ? '↰' : ''}${l.arr.includes('S') ? '↑' : ''}${l.arr.includes('R') ? '↱' : ''}</span>`).join('')}</div>`;
  }
  const ad = autod.on ? `<div class="hp-ad">${autod.mode === 2 ? '🤖' : '⟳'} ${autod.mode === 2 && G.road && !autod.manual ? Math.min(autod.set, G.road.limit) : autod.set}</div>` : '';
  let busRow = '';
  if (isBusH) {
    const M = G.mission, st = M.stop, d = M.ai ? Math.max(0, Math.round(M.ai.routeDist ?? M.ai.dist)) : 0;
    const gi = M.gap && M.gap.info, adv = gi && gi.adv ? gi.adv.k : '';
    const gapTxt = !gi ? '' : adv === 'slow' ? '<em class="w">앞차 가까움 · 천천히</em>' : adv ? '<em class="w">조금 서둘러요</em>' : '<em class="ok">배차 정상</em>';
    const icons = `${P.bell ? '<em class="bell">🔔 정차</em>' : ''}${P.obj.doors.some((x) => x.target > 0) ? '<em>🚪 문 열림</em>' : ''}`;
    const hd = M.home ? Math.round(M.homeD || 0) : 0;
    busRow = M.home ? `<div class="hp-bus"><span>🅿️ 회송 · ${M.home.name}</span><b>${hd >= 1000 ? (hd / 1000).toFixed(1) + 'km' : hd + 'm'}</b>${icons}</div>` : `<div class="hp-bus"><span>🚏 ${st ? st.name : '-'}</span><b>${M.state === 'stopped' ? '정차 중' : d >= 1000 ? (d / 1000).toFixed(1) + 'km' : d + 'm'}</b>${icons}${gapTxt}</div>${G.hintT > 0 && $('#hint').textContent ? `<div class="hp-hint">${$('#hint').textContent}</div>` : ''}`;
  }
  const html = `<div class="hp-row">${navh}<div class="hp-spd ${over ? 'over' : ''}"><b>${kmh}</b><small>km/h</small></div>${lim ? `<div class="hp-lim ${over ? 'over' : ''}">${lim}</div>` : ''}${ad}</div>${busRow}${lanes}`;
  if (html !== lastHudProj) { el.innerHTML = html; lastHudProj = html; }
}
function updateNavHud(info) {
  const ui = $('#navui');
  const cw = $('#camwarn');
  const ca = nav.camAhead;
  if (ca && !G.P.onFoot) {
    cw.classList.remove('hidden');
    $('#cw-lim').textContent = ca.c.limit; $('#cw-dist').textContent = fmtDist(ca.d);
    cw.classList.toggle('over', G.P.sim.kmh > ca.c.limit);
  } else cw.classList.add('hidden');
  const bar = $('#nav-bar');
  if (!info) { ui.classList.add('hidden'); bar.classList.add('hidden'); lastNavHtml = ''; return; }
  // 버스 운행 중엔 아래 목적지 줄을 빼요 (임무 카드 · 앞유리 HUD에 다음 정류장이 이미 있어서 겹침)
  ui.classList.remove('hidden'); bar.classList.toggle('hidden', !!(G.mission && G.mission.route));
  const m = info.m, t = m.toHwy || m.offHwy ? (m.t === 'S' ? 'R' : m.t) : m.t;
  $('#nav-prog').style.width = Math.round(clamp(1 - info.dNext / 300, 0, 1) * 100) + '%';
  const key = t + '|' + Math.round(info.dNext / 10) + '|' + (info.m2 ? info.m2.t : '') + '|' + (info.lanes ? info.lanes.map((l) => (l.rec ? 1 : 0)).join('') : '') + '|' + Math.round(info.remain / 50) + '|' + Math.round(info.tRemain / 30);
  if (key === lastNavHtml) return;
  lastNavHtml = key;
  $('#nav-arrow').innerHTML = arrowSVG(t);
  $('#nav-arrow').className = 'nc-arrow ' + (info.dNext < 120 ? 'soon' : '');
  const dTxt = fmtDist(info.dNext), num = dTxt.replace(/[^0-9.]/g, ''), unit = dTxt.replace(/[0-9.]/g, '').trim();
  $('#nav-dist').innerHTML = `${num}<small>${unit}</small>`;
  $('#nav-turn').textContent = m.t === 'G' ? '목적지 도착' : m.toHwy ? '고속도로 진입' : m.offHwy ? '고속도로 출구' : TURN_WORD[m.t];
  $('#nav-road').textContent = m.t === 'G' ? info.dest.name : (m.road ? m.road + ' 방면' : '도로를 따라가세요');
  const m2 = info.m2;
  $('#nav-then').innerHTML = m2 && m2.at - m.at < 400 ? `그 다음 <span class="mini">${arrowSVG(m2.t)}</span> ${m2.t === 'G' ? '목적지' : TURN_WORD[m2.t]} · ${fmtDist(m2.at - m.at)}` : '';
  $('#nav-then').classList.toggle('hidden', !$('#nav-then').innerHTML);
  const ln = $('#nav-lanes');
  if (info.lanes) {
    const icon = { L: 'L', LS: 'LS', S: 'S', SR: 'SR', R: 'R' };
    ln.innerHTML = info.lanes.map((l) => `<i class="${l.rec ? 'rec' : ''} ${l.bus ? 'bus' : ''}">${laneIcon(icon[l.arr])}${l.bus ? '<em>버스</em>' : ''}</i>`).join('');
    ln.classList.remove('hidden');
  } else ln.classList.add('hidden');
  $('#nav-rem').textContent = fmtDist(info.remain);
  const h = (env.hour + (info.tRemain * S.settings.timeSpeed) / 3600) % 24;
  $('#nav-eta').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  $('#nav-min').textContent = `${Math.max(1, Math.round(info.tRemain / 60))}분 · 도착`;
  $('#nav-dest').textContent = (nav.auto ? '🚏 ' : '') + info.dest.name;
}
function laneIcon(k) {
  const L = '<path d="M20 34 V20 Q20 14 14 14 H8 M4 14 L10 8 V20 Z" />', S2 = '<path d="M20 34 V8 M14 12 L20 4 L26 12 Z" />', R = '<path d="M20 34 V20 Q20 14 26 14 H32 M36 14 L30 8 V20 Z" />';
  const parts = { L: [L], LS: [L, S2], S: [S2], SR: [S2, R], R: [R] }[k] || [S2];
  return `<svg viewBox="0 0 40 40">${parts.join('')}</svg>`;
}
// 🖥 태블릿에 고른 화면마다 필요한 내용
function tabExtra(d, L, P) {
  const has = (k) => L.l === k || L.r === k, sim = P.sim, M = G.mission, km = Math.round(Math.abs(sim.kmh));
  if (has('stops')) {
    const R = M && M.route, st = R && R.stops; d.stops = { list: [], at: 0, all: 0 };
    if (st && st.length) {
      const i0 = M.home ? st.length : clamp(M.idx || 0, 0, st.length), all = Math.min(M.maxStops || st.length, st.length) || st.length, list = [];
      for (let i = i0; i < st.length && list.length < 6; i++) { const s = st[i], w = i === i0 ? s.waiting || 0 : 0, al = (M.onboard || []).filter((q) => q === i).length; list.push({ n: s.name, dist: i === i0 ? d.dist : '', last: i === st.length - 1, sub: i === i0 && (w || al) ? [w ? `기다리는 손님 ${w}명` : '', al ? `내릴 손님 ${al}명` : ''].filter(Boolean).join(' · ') : '' }); }
      if (M.home) list.push({ n: '🅿️ ' + M.home.name, dist: '', last: true, sub: '' });
      d.stops = { list, no: d.no || String(R.id), color: R.color, at: Math.min(i0 + 1, all), all };
    }
  }
  if (has('car') || has('drive')) { const dr = P.obj.doors || []; d.car = { kmh: km, fuel: Math.round(P.own.fuel || 0), ev: !!P.spec.ev, d0: !!(dr[0] && dr[0].t > 0.1), d1: dr[1] ? dr[1].t > 0.1 : null, pax: M && M.onboard ? M.onboard.length : 0, gear: P.park ? 'P' : sim.gear === 'R' ? 'R' : P.gearMode === 'N' ? 'N' : 'D', park: !!P.park, brake: +(G.brkIn > 0.05), km: ((S.stats.km || 0) - (G.km0 ?? (G.km0 = S.stats.km || 0))).toFixed(1) }; }
  if (has('drive')) { const o = S.settings.ad || {}; d.ad = { on: autod.on, mode: autod.mode, set: Math.round(autod.set), style: styleName(o.style), ofs: +o.ofs || 0, own: autod.manual, gap: autod.gapI, pass: o.pass !== false, status: autod.status, why: autod.on ? autod.why : G.aebOn ? '충돌방지 작동' : '' }; }
}
function aroundData(P) {
  const s = P.sim, up = s.level === 'hwy', A = aroundData.o || (aroundData.o = { edges: [], cars: [], peds: [] }), R = 75, y = P.y || 0, sc = autod.on ? autod.lead : G.fwd;
  A.edges.length = A.cars.length = A.peds.length = 0; const seen = aroundData.s || (aroundData.s = new Set()); seen.clear();
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of edgesNear(s.x + i * 60, s.z + j * 60)) { if (seen.has(e)) continue; seen.add(e); if (up ? !(e.elevated || e.ramp) : e.elevated && !e.ramp) continue; A.edges.push(e); }
  for (const a of mp.active ? traffic.cars.concat(mp.agents()) : traffic.cars) if (a.active !== false && a.x !== undefined && Math.abs(a.x - s.x) < R && Math.abs(a.z - s.z) < R && Math.abs((a.y || 0) - y) < 3) A.cars.push(a);
  for (const p of traffic.peds) if (p.active && Math.abs(p.x - s.x) < R && Math.abs(p.z - s.z) < R && Math.abs((p.y || 0) - y) < 3) A.peds.push(p);
  const L = autod.mode === 2 ? autod.link : G.road && G.road.link, slow = autod.on ? !!autod.why || autod.aeb : G.aebOn || G.fcw;
  Object.assign(A, { x: s.x, z: s.z, h: s.heading, v: Math.abs(s.vl), len: P.len, wid: P.wid, on: autod.on, slow, who: slow && sc ? sc.who : null, gap: sc && sc.gap < 60 ? Math.round(sc.gap) : null, path: autod.mode === 2 && autod.view ? autod.view.slice(autod.vi || 0) : null, msg: autod.on ? autod.why || autod.status || '자율주행' : G.aebOn ? '충돌방지 작동' : '직접 운전 중', sig: null });
  if (L && L.to.signal && L.stopS !== undefined) { const q = signalState(L.to, L.axis, G.simT); A.sig = q.s === 'G' || q.l === 'G' ? 'G' : q.s === 'Y' || q.l === 'Y' ? 'Y' : 'R'; }
  return A;
}
// 🎛 태블릿 화면 · 자율주행 방식 고르기
function choose(which) {
  if (G.state !== 'play' || !G.P || G.P.onFoot) return; toggleBigMap(false);
  openPick({ S, save, autod, toast, bus: busTab(), engage: () => action('KeyU'), busId: G.P.spec.id, apply: () => { const tb = G.P.obj.tablet; if (tb && tb.setLayout) { if (tb.setMount && tb.setMount(S.settings.tabPos || '', +S.settings.tabSize || 1, S.settings.tabCol || '')) G.snap = true; if (setSkin(S.settings.tabSkin)) tb.fresh = true, tb.redo && tb.redo(); setMapTheme(S.settings.mapTh); tb.setLayout(S.settings.tab); if (G.td) { tabExtra(G.td, tb.lay, G.P); if (tb.lay.l === 'around') G.td.around = aroundData(G.P); tb.draw(G.td); tb.left(G.td); } } } }, which);
}
function busTab() { const P = G.P; return !!(P && P.obj && P.obj.tablet && P.spec.type === 'bus' && !P.onFoot && CAMS[G.camMode][0] === 'driver'); }
// 🧭 버스 운전석: 내비 · 지도를 화면 위 카드 대신 늘 오른쪽 태블릿에
function busNavOn() {
  const P = G.P; return !!(P && P.obj && P.obj.tablet && P.obj.tablet.mg && P.spec.type === 'bus' && !P.onFoot && CAMS[G.camMode][0] === 'driver' && S.settings.tabNav !== false && layOf(S.settings.tab).l === 'nav' && !G.photo && !G.demo && (G.state === 'play' || G.state === 'pause') && !(transit && transit.riding) && !(G.mission instanceof DuoMission));
}
function drawBusNav() {
  const T = G.P.obj.tablet, U = 270, P = G.P; T.setLayout(S.settings.tab); if (T.lay.l !== 'nav') return; const UW = U * T.navW / 560; paintMap(T.mg, UW, U, T.mcv.height / U, 0.7 * UW / U);
  const i = G.navInfo, m = i && i.m, m2 = i && i.m2; let n = null;
  if (m) {
    const d = fmtDist(i.dNext), t = m.toHwy || m.offHwy ? (m.t === 'S' ? 'R' : m.t) : m.t;
    n = { t, num: d.replace(/[^0-9.]/g, ''), unit: d.replace(/[0-9.]/g, '').trim(), word: m.t === 'G' ? (G.mission && G.mission.route ? (G.mission.home ? '차고지' : '정류장') : '목적지') : m.toHwy ? '고속도로 진입' : m.offHwy ? '고속도로 출구' : TURN_WORD[m.t] || '', road: m.t === 'G' ? i.dest.name.replace(/ 정류장$/, '') : m.road || '',
      soon: i.dNext < 120, prog: i.dNext < 300 ? clamp(1 - i.dNext / 300, 0, 1) : 0, lanes: i.lanes && i.dNext < 500 ? i.lanes : null, t2: m2 && m2.at - m.at < 400 ? m2.t : null, d2: m2 ? fmtDist(m2.at - m.at) : '' };
  }
  const lim = G.road && G.road.limit, ca = nav.camAhead;
  T.navOver(n, { limit: lim || 0, over: lim && Math.abs(P.sim.kmh) > lim + 3, cam: ca ? { d: fmtDist(ca.d) } : null, road: (G.road && G.road.name) || '', ex: T.lay.full && G.td ? { clock: G.td.clock, no: G.td.no, color: G.td.color, stop: G.td.stop, dist: G.td.dist } : null });
}
// 🗺️ 안 움직이는 바탕(땅 · 물 · 건물 · 길)은 넉넉한 크기로 한 장 그려 두고 돌려서만 써요. 60m쯤 가면 뒤에서 네 번에 나눠 새로 그려서 바꿔치기 (버벅임 없게)
const MB = {};
function mapBase(id, TM, px, pz, need, q0) {
  const m = MB[id] || (MB[id] = { f: null, b: null, st: 0 }), pad = 75, r = need + pad, q = Math.min(q0, 1400 / (2 * r)), k = TM.id + q.toFixed(3) + r.toFixed(0) + W.edges.length, F = m.f;
  const bad = !F || F.k !== k || Math.max(Math.abs(F.x - px), Math.abs(F.z - pz)) > pad - 4;
  const begin = () => { const S = Math.ceil(2 * r * q), B = m.b && m.b.cv.width === S ? m.b : { cv: Object.assign(document.createElement('canvas'), { width: S, height: S }) }; m.b = B; Object.assign(B, { k, x: px, z: pz, r, q, near: [] }); m.st = 1; };
  if (bad) { begin(); while (m.st) mapStep(m, TM); } else if (m.st) mapStep(m, TM); else if (Math.max(Math.abs(F.x - px), Math.abs(F.z - pz)) > 42) begin();
  return m.f;
}
function mapStep(m, TM) {
  const B = m.b, g = B.cv.getContext('2d'), { x, z, r, q, near } = B, S = B.cv.width; g.setTransform(q, 0, 0, q, S / 2 - x * q, S / 2 - z * q); g.lineCap = g.lineJoin = 'round';
  if (m.st === 1) { g.fillStyle = TM.land; g.fillRect(x - r - 2, z - r - 2, r * 2 + 4, r * 2 + 4); const lc = landOf(TM, W.zoneOf, terrainH); g.imageSmoothingEnabled = true; if (lc) g.drawImage(lc.cv, lc.x, lc.z, lc.w, lc.h); drawWater(g, TM, x, z, r); m.st = 2; return; }
  if (m.st >= 2 && m.st < 3) { const pt = Math.round((m.st - 2) * 8); drawBlds(g, TM, x, z, r, 0.7 / q, pt, 4); m.st = pt < 3 ? 2 + (pt + 1) / 8 : 3; return; }
  if (m.st === 3) for (const e of W.edges) { if (Math.min(e.a.x, e.b.x) > x + r || Math.max(e.a.x, e.b.x) < x - r || Math.min(e.a.z, e.b.z) > z + r || Math.max(e.a.z, e.b.z) < z - r) continue; near.push(e); }
  // 같은 색 · 같은 굵기끼리 한 번에 (테두리 → 속), 고가는 나중에
  const grp = new Map();
  for (const pass of m.st === 3 ? [0, 1] : [2, 3]) {
    grp.clear();
    for (const e of near) { const up = !!(e.elevated || e.ramp); if ((pass >= 2) !== up) continue; const wd = Math.max(5, e.hw * 2), key = pass % 2 ? rCol(TM, e, up) + '|' + wd.toFixed(1) : rCase(TM, e, up) + '|' + (wd + 2.6).toFixed(1); let a = grp.get(key); if (!a) grp.set(key, (a = [])); a.push(e); }
    for (const [key, a] of grp) { const i = key.indexOf('|'); g.strokeStyle = key.slice(0, i); g.lineWidth = +key.slice(i + 1); g.beginPath(); for (const e of a) { g.moveTo(e.a.x, e.a.z); g.lineTo(e.b.x, e.b.z); } g.stroke(); }
  }
  if (m.st === 3) { m.st = 4; return; }
  if (W.rail) { g.strokeStyle = TM.rail; g.lineWidth = 5; g.beginPath(); W.rail.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.stroke(); g.strokeStyle = TM.land; g.lineWidth = 2.4; g.setLineDash([9, 9]); g.stroke(); g.setLineDash([]); }
  const o = m.f; m.f = B; m.b = o; m.st = 0;
}
function drawMinimap() { paintMap(mg0, mini.width, mini.height, 1); }
// 지도 한 장: mg(그릴 곳), w · h(칸), K(칸당 화소), Z(멀리 보기 배율)
function paintMap(mg, w, h, K = 1, Z = 1) {
  // 🗺️ 요즘 내비 모양: 모서리가 둥근 네모 · 밝은 지도 · 가는 방향이 위 · 내 차는 아래쪽 (앞길이 더 많이 보이게)
  const P = G.P, sim = P.sim;
  const cx = w / 2, cy = h * (K > 1 ? 0.72 : 0.64);
  const px = P.onFoot ? P.px : sim.x, pz = P.onFoot ? P.pz : sim.z;
  const th = CAMS[G.camMode][0] === 'free' ? G.free.yaw : P.onFoot ? G.camHeading + G.lookYaw : sim.heading;
  const s = w / 520 * (sim.kmh > 70 ? 0.7 : 1) * (Z === 1 ? 1 : 1 / Z * 0.9);
  const c = Math.cos(th), sn = Math.sin(th);
  const a = -s * c, b = -s * sn, cc = s * sn, d = -s * c;
  mg.setTransform(K, 0, 0, K, 0, 0);
  mg.clearRect(0, 0, w, h);
  const TM = mapTh(S.settings.mapTh, env.nightF);
  mg.fillStyle = TM.land; mg.fillRect(0, 0, w, h);
  mg.save();
  mg.setTransform(a * K, b * K, cc * K, d * K, (cx - (a * px + cc * pz)) * K, (cy - (b * px + d * pz)) * K);
  mg.lineCap = 'round'; mg.lineJoin = 'round';
  const R0 = 380 / s * (w / 520), BL = mapBase(K > 1 ? 'tab' : 'mini', TM, px, pz, Math.hypot(w / 2, Math.max(cy, h - cy)) / s, s * K), near = BL.near;
  mg.imageSmoothingEnabled = true; mg.drawImage(BL.cv, BL.x - BL.r, BL.z - BL.r, BL.r * 2, BL.r * 2);
  const mm = G.mission?.minimap?.() || {};
  if (mm.path) {
    let MP = drawMinimap.mp; // 노선 줄: 길 조각이 만나는 곳은 가운데로 이어서 매끈하게 (한 번만 계산)
    if (!MP || MP.of !== mm.path) {
      const v = []; let pe = null; for (const l of mm.path) { const o = l.median / 2 + (l.n - 0.5) * 3.3, A = { x: l.from.x + l.right.x * o, z: l.from.z + l.right.z * o }, E = { x: l.to.x + l.right.x * o, z: l.to.z + l.right.z * o }; if (pe && Math.hypot(pe.x - A.x, pe.z - A.z) < 40) { const q = v[v.length - 1]; q.x = (q.x + A.x) / 2; q.z = (q.z + A.z) / 2; } else v.push(A); v.push(E); pe = E; }
      const o = []; for (let i = 0; i < v.length; i++) { const p = v[i - 1], q = v[i], n = v[i + 1]; if (!p || !n) { o.push(q); continue; } const a1 = Math.hypot(p.x - q.x, p.z - q.z), a2 = Math.hypot(n.x - q.x, n.z - q.z), t1 = Math.min(0.45, 9 / Math.max(1, a1)), t2 = Math.min(0.45, 9 / Math.max(1, a2)), A = { x: q.x + (p.x - q.x) * t1, z: q.z + (p.z - q.z) * t1 }, C = { x: q.x + (n.x - q.x) * t2, z: q.z + (n.z - q.z) * t2 }; o.push(A, { x: (A.x + 2 * q.x + C.x) / 4, z: (A.z + 2 * q.z + C.z) / 4 }, C); }
      MP = drawMinimap.mp = { of: mm.path, pts: o };
    }
    drawRoute(mg, { route: mm.color, routeC: TM.id === 'night' || TM.id === 'neon' ? '#0c1220' : '#ffffff', chev: 'rgba(255,255,255,.9)' }, MP.pts, 10 / s * (w / 520), px, pz, R0);
    for (const st of mm.stops) { const cur = st === mm.current; mg.fillStyle = cur ? '#ff9d0a' : '#fff'; mg.strokeStyle = cur ? '#fff' : mm.color; mg.lineWidth = (cur ? 3 : 2.4) / s * 0.5; mg.beginPath(); mg.arc(st.door.x, st.door.z, (cur ? 12 : 7) / s * 0.5, 0, Math.PI * 2); mg.fill(); mg.stroke(); }
  }
  if (nav && nav.active && nav.pts) drawRoute(mg, TM, nav.pts, 11 / s * (w / 520), px, pz, R0);
  for (const c of W.cams || []) if (Math.abs(c.x - px) < 400 && Math.abs(c.z - pz) < 400) { mg.fillStyle = '#e5483b'; mg.strokeStyle = '#fff'; mg.lineWidth = 2; mg.beginPath(); mg.arc(c.x, c.z, 5, 0, Math.PI * 2); mg.fill(); mg.stroke(); }
  if (train.obj.group.visible) { mg.strokeStyle = '#1f6fc2'; mg.lineWidth = 6; mg.beginPath(); const tp = train.points(); tp.forEach((q, i) => (i ? mg.lineTo(q.x, q.z) : mg.moveTo(q.x, q.z))); mg.stroke(); }
  for (const c of W.crossings) { mg.fillStyle = W.crossDown[c.id] ? '#e5483b' : '#f2b21a'; mg.fillRect(c.x - 5, c.z - 5, 10, 10); }
  if (mp.active) for (const a3 of mp.agents()) { mg.fillStyle = '#ff5fc8'; mg.strokeStyle = '#fff'; mg.lineWidth = 2; mg.beginPath(); mg.arc(a3.x, a3.z, 7, 0, Math.PI * 2); mg.fill(); mg.stroke(); }
  for (const a2 of traffic.cars) if (a2.active) { mg.fillStyle = a2.isBus ? TM.bus : TM.car; mg.beginPath(); mg.arc(a2.x, a2.z, a2.isBus ? 3.6 : 2.8, 0, Math.PI * 2); mg.fill(); }
  // 같은 노선 버스 위치 (앞차 주황 · 뒷차 보라 · 나머지 노선 색)
  if (G.mission && G.mission.gap && G.mission.gap.info) {
    const gp = G.mission.gap;
    for (const b of gp.fleet()) {
      const q = gp.pointAt(b.d); if (Math.abs(q.x - px) > 900 || Math.abs(q.z - pz) > 900) continue;
      mg.fillStyle = b.rel === 'front' ? '#ff8a3d' : b.rel === 'rear' ? '#9a62f5' : gp.R.color; mg.strokeStyle = '#fff'; mg.lineWidth = 2 / s;
      mg.beginPath(); mg.arc(q.x, q.z, 7 / s, 0, Math.PI * 2); mg.fill(); mg.stroke();
    }
  }
  for (const z of W.zones) if (z.type === 'fuel' || z.type === 'ev') { mg.fillStyle = z.type === 'ev' ? '#2f8ae6' : '#f2742b'; mg.strokeStyle = '#fff'; mg.lineWidth = 2.5; mg.beginPath(); mg.arc((z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2, 7, 0, Math.PI * 2); mg.fill(); mg.stroke(); }
  mg.setTransform(K, 0, 0, K, 0, 0);
  // 화면 밖에 있는 것은 테두리에 화살표로 (네모 안쪽으로 당겨서)
  const edge = (wx, wz, m) => {
    let sx = a * (wx - px) + cc * (wz - pz), sy = b * (wx - px) + d * (wz - pz);
    const k = Math.max(Math.abs(sx) / (sx > 0 ? w - cx - m : cx - m), Math.abs(sy) / (sy > 0 ? h - cy - m : cy - m));
    const out = k > 1; if (out) { sx /= k; sy /= k; }
    return { x: cx + sx, y: cy + sy, out, ang: Math.atan2(sy, sx) };
  };
  const tri = (q, r) => { mg.moveTo(q.x + Math.cos(q.ang) * r, q.y + Math.sin(q.ang) * r); mg.lineTo(q.x + Math.cos(q.ang + 2.4) * r, q.y + Math.sin(q.ang + 2.4) * r); mg.lineTo(q.x + Math.cos(q.ang - 2.4) * r, q.y + Math.sin(q.ang - 2.4) * r); };
  // 목표
  const tg = mm.target || (nav && nav.active && nav.route ? nav.route.goalPt : null);
  if (tg) {
    const q = edge(tg.x, tg.z, 16);
    mg.fillStyle = '#ff9d0a'; mg.strokeStyle = '#fff'; mg.lineWidth = 2.5;
    mg.beginPath(); if (q.out) tri(q, 11); else mg.arc(q.x, q.y, 8, 0, Math.PI * 2);
    mg.closePath(); mg.fill(); mg.stroke();
  }
  // 👥 멀리 있는 친구: 테두리에 분홍 화살표 (어느 쪽에 있는지)
  if (mp.active) for (const f of mp.agents()) {
    const q = edge(f.x, f.z, 14); if (!q.out) continue;
    mg.fillStyle = '#ff5fc8'; mg.strokeStyle = '#fff'; mg.lineWidth = 2; mg.beginPath(); tri(q, 9); mg.closePath(); mg.fill(); mg.stroke();
  }
  // 길 이름 · 가게 이름
  const U = w / 270, nk = K > 1 ? 1 : 0.62; // 태블릿 지도는 크게, 화면 위 작은 지도는 조금만
  drawNames(mg, TM, near, (wx, wz) => [cx + a * (wx - px) + cc * (wz - pz), cy + b * (wx - px) + d * (wz - pz)], w, h, px, pz, R0, 11.5 * (K > 1 ? Math.min(1.25, U) : U * nk + 0.001), [[cx - 20 * U, cy - 20 * U, cx + 20 * U, cy + 20 * U], K > 1 ? [0, 0, Math.min(w, 270), 84] : [0, 0, 0, 0], K > 1 ? [0, h - 46, w, h] : [0, 0, 0, 0]]);
  // 내 차: 앞을 비추는 부채꼴 + 하얀 테두리 화살표
  const cuteT = K > 1 ? tabTheme() : null;
  if (cuteT && cuteT.light) { // 🚌 밝은(귀여운) 태블릿 지도: 내 차 자리에 부릉이 얼굴 (가끔 윙크 · 너무 빠르면 놀란 얼굴)
    const r = 15, q = mg.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 4); q.addColorStop(0, cuteT.acc + '55'); q.addColorStop(1, cuteT.acc + '00'); mg.fillStyle = q; mg.beginPath(); mg.moveTo(cx, cy); mg.arc(cx, cy, r * 4, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); mg.closePath(); mg.fill();
    mg.fillStyle = 'rgba(0,0,0,.16)'; mg.beginPath(); mg.arc(cx, cy + r * 0.14, r * 1.34, 0, Math.PI * 2); mg.fill(); mg.fillStyle = '#fff'; mg.beginPath(); mg.arc(cx, cy, r * 1.3, 0, Math.PI * 2); mg.fill(); mg.strokeStyle = cuteT.acc; mg.lineWidth = 2.2; mg.beginPath(); mg.arc(cx, cy, r * 1.3, 0, Math.PI * 2); mg.stroke();
    const lim0 = G.road && G.road.limit; tabMascot(mg, cx, cy - r * 0.08, r * 1.62, lim0 && Math.abs(sim.kmh) > lim0 + 8 ? 'wow' : G.simT % 6 < 0.35 ? 'wink' : 'happy');
  } else
  { const r = 13 * (K > 1 ? 1.05 : U * 0.8), q = mg.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 4.2); q.addColorStop(0, TM.me + '66'); q.addColorStop(1, TM.me + '00'); mg.fillStyle = q; mg.beginPath(); mg.moveTo(cx, cy); mg.arc(cx, cy, r * 4.2, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); mg.closePath(); mg.fill();
    mg.fillStyle = 'rgba(0,0,0,.18)'; mg.beginPath(); mg.arc(cx, cy + r * 0.16, r * 1.12, 0, Math.PI * 2); mg.fill(); mg.fillStyle = '#fff'; mg.beginPath(); mg.arc(cx, cy, r * 1.06, 0, Math.PI * 2); mg.fill(); mg.fillStyle = TM.me; mg.beginPath(); mg.arc(cx, cy, r * 0.88, 0, Math.PI * 2); mg.fill();
    mg.fillStyle = '#fff'; mg.beginPath(); mg.moveTo(cx, cy - r * 0.6); mg.lineTo(cx + r * 0.46, cy + r * 0.46); mg.lineTo(cx, cy + r * 0.2); mg.lineTo(cx - r * 0.46, cy + r * 0.46); mg.closePath(); mg.fill(); }
  // 북쪽 표시 (지도가 돌아가므로): 테두리 근처의 작은 N
  {
    const q = edge(px, pz + 1e5, 17);
    mg.fillStyle = 'rgba(255,255,255,.95)'; mg.strokeStyle = 'rgba(40,55,75,.22)'; mg.lineWidth = 1; mg.beginPath(); mg.arc(q.x, q.y, 11, 0, Math.PI * 2); mg.fill(); mg.stroke();
    mg.fillStyle = '#e5483b'; mg.font = '900 13px sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText('N', q.x, q.y + 1);
  }
  mg.restore();
}

// ===================== 채팅 =====================
function chatLine(name, msg) {
  const box = $('#chatlog');
  const d = document.createElement('div');
  d.innerHTML = '<b></b> <span></span>';
  d.querySelector('b').textContent = name; d.querySelector('span').textContent = msg;
  box.appendChild(d);
  while (box.children.length > 6) box.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 12000);
}
// 빠른 채팅 (패드: 버튼으로 고르는 말)
const QCHAT = ['안녕하세요 👋', '같이 달려요! 🚗', '따라와요!', '잠깐만요 ✋', '먼저 가세요 🙂', '고마워요 🙏', '최고예요 👍', '잘 가요 👋'];
$('#race-open').onclick = () => { if (race) race.open(); };
$('#tt-open').onclick = () => { if (race) { if (race.on) race.quit(); else race.solo(); } };
$('#qchat-btn').onclick = () => {
  const L = $('#qchat-list');
  if (!L.classList.contains('hidden')) { L.classList.add('hidden'); return; }
  L.innerHTML = QCHAT.map((t, i) => `<button data-q="${i}">${t}</button>`).join('') + (document.body.classList.contains('pads') ? '' : '<button data-q="kb">⌨️ 직접 쓰기</button>');
  L.querySelectorAll('button').forEach((b) => b.onclick = () => {
    L.classList.add('hidden');
    if (b.dataset.q === 'kb') { openChat(); return; }
    const t = QCHAT[+b.dataset.q]; if (mp && mp.active) { mp.say(t); chatLine(S.mp.name + ' (나)', t); }
  });
  L.classList.remove('hidden');
};
function openChat() {
  const inp = $('#chatin');
  inp.classList.remove('hidden'); inp.value = ''; inp.focus();
  G.keys = {};
  inp.onkeydown = (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Enter') { const t = inp.value.trim(); if (t) { mp.say(t); chatLine(S.mp.name + ' (나)', t); } inp.blur(); }
    if (ev.key === 'Escape') inp.blur();
  };
  inp.onblur = () => inp.classList.add('hidden');
}
