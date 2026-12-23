// 📹 차 안 카메라 화면 (후측방 · 후방 · 서라운드)
//  - 깜빡이를 켜면 그쪽 뒤가 보여요: 디지털 계기판의 왼쪽/오른쪽 자리, 버스는 운전석 옆 태블릿에
//  - 후진(R)하면 서라운드뷰와 후방 카메라가 계기판 안에 나란히
//  - 계기판이 바늘식(아날로그)이거나 바깥 시점이면 화면 위 작은 창으로
// 카메라 그림은 작은 텍스처에 몇 프레임마다 한 번만 그리고, 그 그림을 '유리 창' 판에 붙여 보여 줘요 (운전대에 가려지는 것까지 진짜처럼)
import * as THREE from 'three';
import { warpShader } from './warp.js';

const PLANE = new THREE.PlaneGeometry(1, 1);
const VERT = `varying vec2 vUv;
void main() { vUv = uv;
#include <begin_vertex>
#include <project_vertex>
}`;
const FRAG = `uniform sampler2D map, lab; uniform float uAsp, uImg, uR, uA, uFlip, uWarn, uT, uBez, uDim, uOff; uniform vec3 uCol;
varying vec2 vUv;
float box( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
void main() {
	vec2 p = ( vUv - 0.5 ) * vec2( uAsp, 1.0 ), h = vec2( uAsp, 1.0 ) * 0.5;
	float d = box( p, h, uR ), px = fwidth( d ) + 1e-5;
	float cover = 1.0 - smoothstep( - px, 0.0, d );
	if ( cover * uA < 0.004 ) discard;
	vec2 hi = h - uBez; float di = box( p, hi, max( uR - uBez, 0.02 ) );
	vec2 uv = p / ( 2.0 * hi ) + 0.5;                          // 테두리 안쪽 0..1
	float aIn = hi.x / hi.y; vec2 c = uv - 0.5;                // 그림 비율 맞춤 (넘치는 쪽은 자름)
	if ( aIn > uImg ) c.y *= uImg / aIn; else c.x *= aIn / uImg;
	c.x *= mix( 1.0, - 1.0, uFlip );
	vec3 img = texture2D( map, c + 0.5 ).rgb * uDim;
	float vig = smoothstep( 1.15, 0.35, length( ( uv - 0.5 ) * vec2( 1.0, 1.1 ) ) * 1.25 );
	img *= mix( 0.62, 1.06, vig );
	img = mix( vec3( 0.012, 0.017, 0.024 ), img, 1.0 - uOff );
	vec4 l = texture2D( lab, uv ); img = mix( img, l.rgb, l.a );
	img += vec3( 0.05, 0.06, 0.07 ) * smoothstep( 0.35, 1.0, uv.y + ( uv.x - 0.5 ) * 0.25 ) * 0.35;   // 유리 윗면 빛
	vec3 bez = mix( vec3( 0.006, 0.008, 0.011 ), vec3( 0.055, 0.062, 0.072 ), smoothstep( - 0.5, 0.5, p.y ) );
	vec3 col = mix( img, bez, smoothstep( - px, 0.0, di ) );
	float line = 1.0 - smoothstep( px * 0.6, px * 1.8, abs( di + px * 0.6 ) );
	float pulse = 0.55 + 0.45 * sin( uT * 13.0 );
	vec3 lc = mix( uCol, vec3( 1.0, 0.10, 0.05 ), uWarn );
	col = mix( col, lc * mix( 0.75, 1.5, uWarn * pulse ), line * mix( 0.8, 1.0, uWarn ) );
	float glow = exp( - max( - di, 0.0 ) * 15.0 ) * step( di, 0.0 );
	col += vec3( 1.0, 0.08, 0.03 ) * glow * uWarn * pulse * 0.9 + uCol * glow * 0.05 * ( 1.0 - uWarn );
	gl_FragColor = vec4( col, cover * uA );
	#include <colorspace_fragment>
}`;

const FONT = '"Noto Sans KR", sans-serif';
const T = (t) => (globalThis.HP_I18N ? globalThis.HP_I18N.tr(t) : t);

function makePane(imgAsp) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const u = { map: { value: null }, lab: { value: tex }, uAsp: { value: 1 }, uImg: { value: imgAsp }, uR: { value: 0.07 }, uA: { value: 0 }, uFlip: { value: 0 }, uWarn: { value: 0 }, uT: { value: 0 }, uBez: { value: 0.02 }, uDim: { value: 1 }, uOff: { value: 0 }, uCol: { value: new THREE.Color(0x35d6ff) } };
  const mat = warpShader(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  const mesh = new THREE.Mesh(PLANE, mat); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false;
  return { mesh, u, cv, g: cv.getContext('2d'), tex, key: '', a: 0, want: 0, host: null, asp: 1 };
}
const rrect = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

export class SideCam {
  constructor(renderer, overlay, lite) {
    this.r = renderer; this.overlay = overlay; this.lite = lite;
    const rt = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { samples: lite ? 0 : 4 }); t.texture.colorSpace = THREE.SRGBColorSpace; t.texture.generateMipmaps = false; return t; };
    this.RT = { side: lite ? rt(460, 352) : rt(520, 400), rear: lite ? rt(520, 352) : rt(600, 400), top: lite ? rt(260, 374) : rt(320, 460) };
    const far = lite ? 120 : 320;
    this.cam = { side: new THREE.PerspectiveCamera(46, 1.3, 0.12, far), rear: new THREE.PerspectiveCamera(84, 1.5, 0.12, far), top: new THREE.PerspectiveCamera(50, 0.7, 0.5, 80) };
    this.pool = []; this.n = 0; this.mode = null; this.t = 0; this.near = null; this.watch = { l: null, r: null };
    this.where = ''; // 시험용: 어디에 띄웠는지
  }
  pane(i, img) {
    while (this.pool.length <= i) this.pool.push(makePane(1));
    const p = this.pool[i]; p.u.map.value = this.RT[img].texture; p.u.uImg.value = this.RT[img].width / this.RT[img].height; p.img = img; return p;
  }
  // 판을 붙일 곳: mesh(계기판 · 태블릿 · 내비 화면)의 일부 [x0,y0,x1,y1] (왼쪽 위 0 → 오른쪽 아래 1) 또는 화면 px 네모
  attach(p, host, rect, o = {}) {
    if (p.host !== host) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); host.add(p.mesh); p.host = host; p.a = 0; }
    const m = p.mesh, [x0, y0, x1, y1] = rect;
    let asp;
    if (host === this.overlay) {
      m.position.set((x0 + x1) / 2, innerHeight - (y0 + y1) / 2, 0.4); m.scale.set(x1 - x0, y1 - y0, 1); asp = (x1 - x0) / Math.max(1, y1 - y0); p.pxH = y1 - y0;
      p.mesh.material.depthTest = false;
    } else {
      m.position.set((x0 + x1) / 2 - 0.5, 0.5 - (y0 + y1) / 2, (o.lift || 0.004) / (host.scale.z || 1)); m.scale.set(x1 - x0, y1 - y0, 1);
      asp = ((x1 - x0) * host.scale.x) / ((y1 - y0) * host.scale.y); p.pxH = 150; p.mesh.material.depthTest = true;
    }
    p.asp = asp; p.u.uAsp.value = asp; p.u.uR.value = o.r ?? 0.075; p.u.uBez.value = o.bez ?? 0.022; p.u.uFlip.value = o.flip ? 1 : 0;
    if (o.col) p.u.uCol.value.set(o.col); else p.u.uCol.value.set(0x35d6ff);
    p.want = 1; p.used = this.n; p.kind = o.kind;
  }
  // 매 프레임 (그리기 직전). st: { P, side: -1|0|1, rev, hosts: { cluster, hu, tablet }, driver, dist, steer, popup, revPopup, nightF, warn }
  update(dt, st) {
    this.n++; this.t += dt; this.st = st;
    const P = st.P, H = st.hosts || {}; this.mode = st.rev ? 'rev' : st.side ? 'side' : null; this.where = '';
    if (this.mode === 'side') {
      const L = st.side < 0, w = L ? this.watch.l : this.watch.r, warn = w ? 1 : 0, spots = [];
      if (H.cluster) spots.push([H.cluster.mesh, L ? H.cluster.cam.L : H.cluster.cam.R, { r: 0.09, col: H.cluster.col }, 'cluster']);
      if (H.tablet) spots.push([H.tablet, [0.59, 0.012, 0.994, 0.988], { r: 0.05, bez: 0.012, lift: 0.0025 }, 'tablet']); // 오른쪽 칸만 — 왼쪽 내비는 늘 보여요
      if (!spots.length && H.hu) spots.push([H.hu, L ? [0.012, 0.03, 0.49, 0.97] : [0.51, 0.03, 0.988, 0.97], { r: 0.05, lift: 0.004 }, 'hu']);
      if (!spots.length && st.popup) spots.push([this.overlay, st.popup, { r: 0.085, bez: 0.045 }, 'popup']);
      spots.forEach(([h, r, o, nm], i) => { const p = this.pane(i, 'side'); this.attach(p, h, r, { ...o, flip: true, kind: 'side' }); p.u.uWarn.value += ((warn ? 1 : 0) - p.u.uWarn.value) * Math.min(1, dt * 12); this.labSide(p, L, w, P); this.where += nm + ' '; });
    } else if (this.mode === 'rev') {
      const near = st.dist, warn = near != null && near < 0.7 ? 1 : 0; let A = null, B = null, h = null, o = {};
      if (H.cluster) { [A, B] = H.cluster.cam.rev; h = H.cluster.mesh; o = { r: 0.07 }; this.where = 'cluster'; }
      else if (H.hu) { h = H.hu; A = [0.012, 0.03, 0.33, 0.97]; B = [0.342, 0.03, 0.988, 0.97]; o = { r: 0.05, lift: 0.004 }; this.where = 'hu'; }
      else if (st.revPopup) { h = this.overlay; [A, B] = st.revPopup; o = { r: 0.06, bez: 0.03 }; this.where = 'popup'; }
      if (h) {
        const a = this.pane(0, 'top'), b = this.pane(1, 'rear');
        this.attach(a, h, A, { ...o, kind: 'top' }); this.attach(b, h, B, { ...o, flip: true, kind: 'rear' });
        for (const p of [a, b]) p.u.uWarn.value += (warn - p.u.uWarn.value) * Math.min(1, dt * 12);
        this.labTop(a, P, near); this.labRear(b, P, st.steer || 0, near);
      }
    }
    // 태블릿에 늘 켜 둔 카메라 (사용자가 고른 화면): 깜빡이 카메라가 뜨면 그 칸은 비켜요
    this.keep = null;
    if (H.tablet && st.tabCam) for (const c of st.tabCam) {
      let r = c.rect; if (this.mode === 'side') { if (c.side === 'r') continue; if (c.side === 'f') r = [0.006, 0.012, 0.577, 0.988]; }
      if (c.side !== 'r' && st.tabMap) r = st.tabMap(r);
      const p = this.pane(c.side === 'r' ? 4 : 3, c.kind); this.attach(p, H.tablet, r, { r: 0.05, bez: 0.012, lift: 0.0022, flip: c.kind === 'rear', kind: c.kind }); (this.keep || (this.keep = [])).push(c.kind);
      if (c.kind === 'top') this.labTop(p, P, null); else this.labRear(p, P, st.steer || 0, null);
    }
    for (const p of this.pool) {
      if (p.used !== this.n) p.want = 0;
      p.a += (p.want - p.a) * Math.min(1, dt * (p.want ? 9 : 14)); if (!p.want && p.a < 0.02) p.a = 0;
      p.u.uA.value = Math.min(1, p.a * 1.15); p.u.uT.value = this.t; p.u.uDim.value = 1 + (st.nightF || 0) * 1.3; p.mesh.visible = p.a > 0.01;
      const k = 0.94 + 0.06 * p.a; if (p.a > 0 && p.want) { p.mesh.scale.x *= k; p.mesh.scale.y *= k; } // 살짝 커지며 나타남
    }
    if ((this.mode || this.keep) && P) this.shoot(P);
  }
  hideAll() { for (const p of this.pool) { p.a = 0; p.want = 0; p.mesh.visible = false; } this.mode = null; }
  // ---- 카메라 자리 잡고 텍스처에 그리기 ----
  shoot(P) {
    const g = P.obj.group, x = g.position.x, y = g.position.y, z = g.position.z, h = g.rotation.y, s = Math.sin(h), c = Math.cos(h), sp = P.spec, L = sp.len || 4.6, W = sp.wid || 1.85, Hh = sp.hei || 1.5, bus = sp.type === 'bus';
    const q = (l, f, up) => [x + c * l + s * f, y + up, z - s * l + c * f]; // 차 기준: 왼쪽 l · 앞 f · 위 up
    const list = [], ev = this.lite ? 3 : 2;
    if (this.keep && this.mode !== 'rev') { // 늘 켜 둔 화면은 느긋하게 (가벼운 모드: 6장에 한 번, 카메라 둘이면 번갈아)
      const e2 = this.lite ? 6 : 3, i = Math.floor(this.n / e2) % this.keep.length;
      if (this.n % e2 === 0 || !this.ready) for (const kd of this.ready ? [this.keep[i]] : this.keep) { if (kd === 'rear') this.placeRear(q, L, Hh, bus); else this.placeTop(x, y, z, s, c, L, W, Hh, bus); list.push(kd); }
    }
    if (this.mode === 'side') {
      if (this.n % ev === 0 || !this.ready) {
        const d = this.st.side < 0 ? 1 : -1, cm = this.cam.side, f = bus ? L / 2 - 0.5 : L * 0.17, up = bus ? Math.min(2.3, Hh - 0.9) : Math.max(0.98, Hh * 0.7);
        cm.position.set(...q(d * (W / 2 + (bus ? 0.32 : 0.2)), f, up)); cm.lookAt(...q(d * (W / 2 + (bus ? 2.5 : 1.75)), f - 10, bus ? -0.1 : 0.25)); cm.fov = bus ? 50 : 46;
        list.push('side');
      }
    } else if (this.mode === 'rev') {
      if (this.n % ev === 0 || !this.ready) { this.placeRear(q, L, Hh, bus); list.push('rear'); }
      if (this.n % (ev * 2) === 1 || !this.ready) {
        this.placeTop(x, y, z, s, c, L, W, Hh, bus); list.push('top');
      }
    }
    if (!list.length) return;
    const vis = this.pool.map((p) => p.mesh.visible); this.pool.forEach((p) => { p.mesh.visible = false; });
    const mf = P.obj.mirrorFaces; if (mf) mf.forEach((f) => { f.visible = false; });
    const r = this.r, prev = r.getRenderTarget();
    for (const k of list) { const cm = this.cam[k], t = this.RT[k]; cm.aspect = t.width / t.height; cm.updateProjectionMatrix(); r.setRenderTarget(t); r.render(this.st.scene, cm); }
    r.setRenderTarget(prev);
    if (mf) mf.forEach((f) => { f.visible = true; });
    this.pool.forEach((p, i) => { p.mesh.visible = vis[i]; });
    this.ready = true;
  }
  placeTop(x, y, z, s, c, L, W, Hh, bus) {
    const cm = this.cam.top, a = 0.72, need = Math.max(L + (bus ? 6.4 : 4.2), (W + 4) / a); cm.fov = 50;
    cm.position.set(x, y + Hh * 0.6 + (need / 2) / Math.tan(25 * Math.PI / 180), z); cm.up.set(s, 0, c); cm.lookAt(x, y, z);
  }
  placeRear(q, L, Hh, bus) {
    const cm = this.cam.rear, b = L / 2 + 0.12, up = bus ? 2.2 : Math.min(1.05, Hh * 0.62);
    cm.position.set(...q(0, -b, up)); cm.lookAt(...q(0, -b - (bus ? 3.1 : 2.3), 0)); cm.updateMatrixWorld();
    this.rq = q;
  }
  // ---- 글씨 · 선 (바뀔 때만 다시 그림) ----
  begin(p, key) {
    const h = Math.round(Math.max(150, Math.min(420, (p.pxH || 150) * (this.lite ? 1.6 : 2.4)))), w = Math.round(h * p.asp), k = key + '|' + w + 'x' + h;
    if (p.key === k) return null; p.key = k;
    if (p.cv.width !== w || p.cv.height !== h) { p.cv.width = w; p.cv.height = h; p.tex.dispose(); }
    p.g.setTransform(1, 0, 0, 1, 0, 0); p.g.clearRect(0, 0, w, h); p.tex.needsUpdate = true; return [p.g, w, h];
  }
  chip(g, x, y, s, txt, col, bg = 'rgba(6,10,15,.72)', right = false) {
    g.font = `800 ${s}px ${FONT}`; const w = g.measureText(txt).width + s * 1.1, h = s * 1.65, x0 = right ? x - w : x;
    g.fillStyle = bg; rrect(g, x0, y, w, h, h / 2); g.fill(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x0 + w / 2, y + h * 0.53); return w;
  }
  labSide(p, L, w, P) {
    const kmh = Math.round(P.sim.kmh), dist = w ? Math.max(0, Math.round(w.d)) : -1, R = this.begin(p, `s${L}${dist}${kmh}`); if (!R) return;
    const [g, W, H] = R, u = H / 10, m = u * 0.75;
    let gr = g.createLinearGradient(0, H, 0, H - u * 3); gr.addColorStop(0, 'rgba(3,6,9,.78)'); gr.addColorStop(1, 'rgba(3,6,9,0)'); g.fillStyle = gr; g.fillRect(0, H - u * 3, W, u * 3);
    // 거리 눈금: 가까운 곳 빨강 · 가운데 노랑 (차 옆에서 뒤로)
    const x0 = L ? W - u * 0.6 : u * 0.6, dir = L ? -1 : 1;
    [[0.80, '#ff5342', 3.1], [0.665, '#ffc93c', 2.5], [0.59, '#4be38a', 1.9]].forEach(([yy, col, len]) => { g.strokeStyle = col; g.globalAlpha = 0.9; g.lineWidth = u * 0.13; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, H * yy); g.lineTo(x0 + dir * u * len, H * yy); g.stroke(); }); g.globalAlpha = 1;
    // 위: 어느 쪽인지
    if (L) this.chip(g, m, m, u * 1.05, '◀ ' + T('왼쪽 뒤'), '#7dffb0'); else this.chip(g, W - m, m, u * 1.05, T('오른쪽 뒤') + ' ▶', '#7dffb0', undefined, true);
    // 아래: 속도 · 차가 오면 알림
    if (!w || W > H * 1.45) { g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `900 ${u * 1.75}px ${FONT}`; const sw = g.measureText(String(kmh)).width; g.fillText(String(kmh), m, H - m); g.fillStyle = 'rgba(220,232,240,.75)'; g.font = `700 ${u * 0.8}px ${FONT}`; g.fillText('km/h', m + sw + u * 0.25, H - m); }
    if (w) { const t = dist > 1 ? `${T('차가 와요')} ${dist}m` : T('옆에 차 있어요'); this.chip(g, W - m, H - m - u * 1.95, u * 1.15, '⚠ ' + t, '#fff', 'rgba(232,44,28,.92)', true); }
  }
  labTop(p, P, near) {
    const z = near == null ? 9 : near < 0.7 ? 0 : near < 1.6 ? 1 : near < 3 ? 2 : 3, R = this.begin(p, 't' + z); if (!R) return;
    const [g, W, H] = R, u = Math.min(H / 12, W / 8);
    // 뒤쪽 감지 물결: 가까울수록 빨강
    const L = P.spec.len || 4.6, need = Math.max(L + (P.spec.type === 'bus' ? 6.4 : 4.2), ((P.spec.wid || 1.85) + 4) / 0.72), y0 = H * (0.5 + (L / 2) / need * 0.98), cols = ['#ff4433', '#ff9a2e', '#ffd43b'];
    if (z < 3) for (let i = z; i < 3; i++) { g.strokeStyle = cols[i]; g.globalAlpha = i === z ? 0.95 : 0.35; g.lineWidth = u * 0.34; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2, y0 - W * 0.16, W * (0.2 + i * 0.07), Math.PI * 0.27, Math.PI * 0.73); g.stroke(); } g.globalAlpha = 1;
    this.chip(g, u * 0.5, u * 0.5, u * 0.92, T('위에서 보기'), '#bfefff');
  }
  labRear(p, P, steer, near) {
    const lim = P.sim.maxSteer || 0.6, st = Math.round(Math.max(-1, Math.min(1, steer)) * 24) / 24, d = near == null ? -1 : Math.round(near * 10) / 10;
    const R = this.begin(p, `r${st}|${d}|${this.rq ? 1 : 0}`); if (!R || !this.rq) { if (!this.rq) p.key = ''; return; }
    const [g, W, H] = R, u = H / 10, cm = this.cam.rear, v = new THREE.Vector3(), q = this.rq, L = P.spec.len || 4.6, Wd = (P.spec.wid || 1.85) / 2 + 0.12;
    cm.aspect = this.RT.rear.width / this.RT.rear.height; cm.updateProjectionMatrix(); cm.updateMatrixWorld();
    const aIn = p.asp, img = this.RT.rear.width / this.RT.rear.height, kx = aIn > img ? 1 : img / aIn, ky = aIn > img ? aIn / img : 1;
    const pj = (l, f) => { v.set(...q(l, f, 0.02)).project(cm); return [(0.5 - v.x * 0.5 * kx) * W, (0.5 - v.y * 0.5 * ky) * H]; }; // 거울처럼 좌우를 바꿔서
    const line = (pts, col, w, dash) => { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = w * 1.9; g.setLineDash(dash || []); g.lineCap = 'round'; g.lineJoin = 'round'; for (let k = 0; k < 2; k++) { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); g.strokeStyle = col; g.lineWidth = w; } g.setLineDash([]); };
    // ① 똑바로 갈 때의 폭 (흰 점선) ② 지금 핸들대로 갈 길 (거리마다 빨강 · 노랑 · 초록)
    const back = -L / 2 - 0.15, far = P.spec.type === 'bus' ? 7 : 4.5;
    for (const sg of [1, -1]) line([0.2, 1.2, 2.4, far].map((s) => pj(sg * Wd, back - s)), 'rgba(255,255,255,.7)', u * 0.1, [u * 0.35, u * 0.35]);
    const wb = P.sim.wb || L * 0.6, kap = Math.tan(st * lim) / wb, zr = -wb / 2; let px = 0, pz = zr, h = 0; const rail = [[], []], marks = {};
    const off = back - zr; // 뒷바퀴 → 범퍼
    for (let s = 0; s <= far + 0.01; s += 0.25) {
      const cs = Math.cos(h), sn = Math.sin(h), bx = px + sn * off, bz = pz + cs * off;
      const a = [bx + cs * Wd, bz - sn * Wd], b = [bx - cs * Wd, bz + sn * Wd]; if (s > 0.15) { rail[0].push([s, a]); rail[1].push([s, b]); }
      for (const m of [0.5, 1.5, 3]) if (Math.abs(s - m) < 0.01) marks[m] = [a, b];
      px -= sn * 0.25; pz -= cs * 0.25; h -= kap * 0.25;
    }
    const colAt = (s) => (s < 0.6 ? '#ff4a38' : s < 1.6 ? '#ffcf3a' : '#3fe08a');
    for (const rl of rail) for (const [a, b] of [[0, 0.76], [0.5, 1.76], [1.5, 99]]) { const pts = rl.filter(([s]) => s >= a && s <= b).map(([, q2]) => pj(q2[0], q2[1])); if (pts.length > 1) line(pts, colAt(a + 0.2), u * 0.2); }
    for (const m in marks) { const [a, b] = marks[m]; line([pj(a[0], a[1]), pj(b[0], b[1])], colAt(+m), u * 0.2); }
    this.chip(g, u * 0.7, u * 0.7, u * 1.0, T('후방 카메라'), '#bfefff');
    if (d >= 0) this.chip(g, W - u * 0.7, u * 0.7, u * 1.25, d < 0.4 ? T('정지!') : d.toFixed(1) + ' m', '#fff', d < 0.7 ? 'rgba(232,44,28,.94)' : d < 1.6 ? 'rgba(214,140,10,.92)' : 'rgba(6,10,15,.72)', true);
  }
}

// 옆 차로 뒤쪽 살피기: 사각지대에 있거나, 빠르게 다가오는 차. 돌려주는 것 { d: 내 뒤 범퍼에서 거리, ttc } 또는 null
export function watchSide(sim, P, cars, side) {
  const s = Math.sin(sim.heading), c = Math.cos(sim.heading), L = P.len || 4.6, W = P.wid || 1.85, v = Math.max(0, sim.vl); let best = null;
  for (const a of cars) {
    if (!a || a.active === false || a.x === undefined) continue;
    const dx = a.x - sim.x, dz = a.z - sim.z; if (dx * dx + dz * dz > 3600) continue;
    const lon = dx * s + dz * c, lat = (dx * c - dz * s) * side, w2 = (W + (a.wid || 1.8)) / 2; // lat: 그쪽으로 얼마나 떨어졌나 (왼쪽 side=1)
    if (lat < w2 * 0.85 || lat > w2 + 3.3) continue;
    const hx = a.fx !== undefined ? a.fx : Math.sin(a.heading || 0), hz = a.fz !== undefined ? a.fz : Math.cos(a.heading || 0), cos = hx * s + hz * c; if (cos < 0.3) continue; // 마주 오는 차 · 건너는 차는 빼고
    const al = a.len || 4.5, d = -(lon) - (L + al) / 2, va = (a.v !== undefined ? a.v : (a.s || 0) / 3.6) * cos, clo = va - v; // d: 내 뒤 범퍼 ↔ 그 차 앞 범퍼
    if (lon > (L + al) / 2) continue;
    const zone = d < 4.5, ttc = clo > 0.6 ? Math.max(0, d) / clo : 99;
    if (!(zone || (ttc < 3.2 && d < 38))) continue;
    if (!best || d < best.d) best = { d, ttc, lat: lat - w2, a };
  }
  return best;
}
