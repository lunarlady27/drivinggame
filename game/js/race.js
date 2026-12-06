import * as THREE from 'three';

// ===== 친구랑 시합 (멀티플레이 채널 안에서) =====
// 방장이 지금 자리에서 시합을 열면 → 같은 채널 사람들에게 "참가" 알림 → 출발선에 모여 카운트다운 → 체크포인트를 차례로 지나 결승 → 순위
// 서로 주고받는 건 presence 두 칸뿐: rc (방장이 연 시합: 출발점 · 체크포인트 · 출발 시각) · rk (내 진행: 몇 번째 체크포인트 · 기록)

const CP_R = 16; // 체크포인트 통과 반경 (m)
const fmt = (ms) => { const s = Math.max(0, ms) / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };

// 지금 길에서 앞으로 쭉 달리는 코스를 만들어요 (큰길 위주, 유턴 · 막다른 길 X)
export function makeCourse(link, km = 3) {
  if (!link) return null;
  const pts = [];
  let L = link, run = 0, next = 450, guard = 0;
  const seen = new Set();
  while (run < km * 1000 && guard++ < 4000) {
    seen.add(L.id);
    run += L.len;
    if (run >= next) { const p = { x: L.to.x, z: L.to.z }; pts.push([Math.round(p.x), Math.round(p.z)]); next = run + 450 + Math.random() * 200; }
    let outs = L.to.out.filter((O) => O !== L.rev && O.to.out.length > 1 && O.edge.kind !== 'alley' && !O.edge.ramp);
    if (!outs.length) outs = L.to.out.filter((O) => O !== L.rev);
    if (!outs.length) outs = L.to.out; // 막다른 길: 돌아 나오기
    if (!outs.length) break;
    // 곧게 + 큰길 + 안 가 본 길 우선, 가끔은 꺾어서 재미있게
    let best = null, bs = -1e9;
    for (const O of outs) {
      const d = O.dir.x * L.dir.x + O.dir.z * L.dir.z;
      const sc = d * 2 + (6 - Math.min(6, O.edge.osm ?? 4)) * 0.35 + (O.edge.kind === 'alley' ? -3 : 0) + (seen.has(O.id) || seen.has(O.rev && O.rev.id) ? -6 : 0) + Math.random() * 1.6 + (d < -0.3 ? -4 : 0);
      if (sc > bs) { bs = sc; best = O; }
    }
    L = best;
  }
  const end = { x: L.to.x, z: L.to.z };
  const last = pts[pts.length - 1];
  if (!last || Math.hypot(last[0] - end.x, last[1] - end.z) > 120) pts.push([Math.round(end.x), Math.round(end.z)]);
  return pts.length >= 3 ? pts.slice(0, 9) : null;
}

export class Race {
  constructor(ctx) {
    this.c = ctx; // { scene, mp, toast, sim(), place(x,z,h), link(), nav, name() }
    this.R = null; // 지금 하는 시합 { id, host, t0, cp, sx, sz, sh, mine }
    this.k = 0; this.ft = 0; this.marks = []; this.seenOffers = new Set(); this.endT = 0;
    this.box = document.getElementById('racebox');
  }
  get on() { return !!this.R; }
  // 방장: 시합 열기
  open() {
    const { mp, toast } = this.c;
    if (!mp.active) { toast('먼저 멀티플레이 채널에 들어가야 친구랑 시합할 수 있어요', 'bad', 3000); return false; }
    const s = this.c.sim(), L = this.c.link();
    const cp = makeCourse(L, 3);
    if (!cp) { toast('여기서는 코스를 만들 수 없어요. 큰길로 나가서 다시 열어 주세요', 'bad', 3000); return false; }
    const rc = { id: Math.random().toString(36).slice(2, 8), host: this.c.name(), t0: Date.now() + 20000, cp, sx: +s.x.toFixed(1), sz: +s.z.toFixed(1), sh: +s.heading.toFixed(3) };
    this.join(rc, true);
    mp.raceOffer = rc; mp.sendT = 0;
    toast('🏁 시합을 열었어요! 20초 뒤 출발 — 같은 채널 친구들에게 참가 알림이 갔어요', 'good', 4000);
    return true;
  }
  // 다른 사람이 연 시합이 보이면 (mp.js 가 알려 줌)
  offer(name, rc) {
    if (!rc || this.seenOffers.has(rc.id) || (this.R && this.R.id === rc.id)) return;
    if (rc.t0 < Date.now() - 1000) return; // 이미 출발한 시합
    this.seenOffers.add(rc.id);
    this.c.ask(`🏁 <b></b>님이 시합을 열었어요! (${rc.cp.length}개 체크포인트)`, name, () => this.join(rc, false));
  }
  join(rc, mine) {
    this.clear();
    this.R = { ...rc, mine };
    this.k = 0; this.ft = 0; this.endT = 0;
    // 출발선: 방장 뒤로 줄 서기 (이름 순서로 칸 나눔)
    const slot = mine ? 0 : 1 + (Math.abs([...this.c.name()].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % 5);
    const fx = Math.sin(rc.sh), fz = Math.cos(rc.sh), rx = -fz, rz = fx;
    const back = slot * 9, side = slot % 2 ? -1.8 : 1.8;
    this.c.place(rc.sx - fx * back + rx * (slot ? side : 0), rc.sz - fz * back + rz * (slot ? side : 0), rc.sh);
    this.c.mp.rk = { id: rc.id, k: 0, ft: 0 };
    this.makeMarks();
    this.c.mp.sendT = 0;
  }
  makeMarks() {
    const { scene } = this.c;
    for (let i = 0; i < this.R.cp.length; i++) {
      const [x, z] = this.R.cp[i], fin = i === this.R.cp.length - 1;
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: fin ? 0xffffff : 0xffc928, transparent: true, opacity: 0.75, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(8, 0.45, 8, 40), mat);
      ring.position.y = 7; g.add(ring);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 15, 8), new THREE.MeshBasicMaterial({ color: fin ? 0x111111 : 0xff7a00 })); p.position.set(s * 8.4, 7.5, 0); g.add(p); }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: fin ? 0xffffff : 0xffc928, transparent: true, opacity: 0.18, depthWrite: false }));
      beam.position.y = 60; g.add(beam);
      const [nx, nz] = this.R.cp[i + 1] || this.R.cp[i - 1] || [x + 1, z];
      g.rotation.y = Math.atan2(nx - x, nz - z) + (i + 1 < this.R.cp.length ? 0 : Math.PI);
      g.position.set(x, 0, z);
      g.visible = false;
      scene.add(g); this.marks.push(g);
    }
  }
  clear() {
    for (const m of this.marks) { this.c.scene.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    this.marks = [];
    this.R = null;
    if (this.c.mp) { this.c.mp.rk = null; if (this.c.mp.raceOffer) this.c.mp.raceOffer = null; this.c.mp.sendT = 0; }
    if (this.box) this.box.classList.add('hidden');
    const big = document.getElementById('racebig'); if (big) big.classList.add('hidden');
  }
  quit() { if (this.R) { this.c.toast('시합을 그만뒀어요', 'info', 2000); if (this.c.nav) this.c.nav.stop(); } this.clear(); }
  ranking() {
    const R = this.R, me = { name: this.c.name() + ' (나)', k: this.k, ft: this.ft, me: true, d: this.distNext() };
    const list = [me];
    for (const r of this.c.mp.remotes.values()) if (r.rk && r.rk.id === R.id) list.push({ name: r.name || '드라이버', k: r.rk.k || 0, ft: r.rk.ft || 0, d: Math.hypot((R.cp[r.rk.k] || R.cp[R.cp.length - 1])[0] - r.x, (R.cp[r.rk.k] || R.cp[R.cp.length - 1])[1] - r.z) });
    list.sort((a, b) => (a.ft && b.ft ? a.ft - b.ft : a.ft ? -1 : b.ft ? 1 : b.k - a.k || a.d - b.d));
    return list;
  }
  distNext() { const s = this.c.sim(), p = this.R && this.R.cp[this.k]; return p ? Math.hypot(p[0] - s.x, p[1] - s.z) : 0; }
  update(dt) {
    const R = this.R;
    if (!R) return;
    const now = Date.now(), s = this.c.sim();
    const big = document.getElementById('racebig');
    // 출발 전: 출발선에 서 있기
    if (now < R.t0) {
      s.vl = 0; if ("vs" in s) s.vs = 0;
      const left = Math.ceil((R.t0 - now) / 1000);
      big.classList.remove('hidden'); big.textContent = left > 5 ? `🏁 출발까지 ${left}초` : String(left);
      big.classList.toggle('count', left <= 5);
      if (left !== this.lastBeep && left <= 3 && this.c.beep) { this.c.beep(false); this.lastBeep = left; }
    } else if (!this.goShown) {
      this.goShown = true; big.textContent = 'GO!'; big.classList.add('count'); if (this.c.beep) this.c.beep(true);
      setTimeout(() => big.classList.add('hidden'), 1200);
      this.navNext();
    }
    // 체크포인트
    this.marks.forEach((m, i) => { m.visible = i === this.k || i === this.k + 1; if (m.children[0]) m.children[0].material.opacity = i === this.k ? 0.85 : 0.3; });
    if (now >= R.t0 && !this.ft && this.k < R.cp.length) {
      const [x, z] = R.cp[this.k];
      if (Math.hypot(x - s.x, z - s.z) < CP_R) {
        this.k++;
        if (this.k >= R.cp.length) {
          this.ft = now - R.t0;
          const rank = this.ranking().findIndex((e) => e.me) + 1;
          this.c.toast(`🏆 결승! ${fmt(this.ft)} · ${rank}위`, 'good', 5000);
          if (this.c.beep) this.c.beep(true);
          if (this.c.nav) this.c.nav.stop();
          this.endT = now + 90000;
        } else { this.c.toast(`✅ 체크포인트 ${this.k}/${R.cp.length}`, 'good', 1400); if (this.c.beep) this.c.beep(false); this.navNext(); }
        this.c.mp.rk = { id: R.id, k: this.k, ft: this.ft }; this.c.mp.sendT = 0;
      }
    }
    // 시합 상황판
    if (!this.box) this.box = document.getElementById('racebox');
    this.box.classList.remove('hidden');
    const rk = this.ranking();
    const t = now < R.t0 ? '출발 대기' : fmt(this.ft || now - R.t0);
    this.box.innerHTML = `<div class="rb-h">🏁 시합 · ${Math.min(this.k, R.cp.length)}/${R.cp.length} · <b>${t}</b><button class="rb-x" title="그만하기">✕</button></div>` +
      rk.slice(0, 6).map((e, i) => `<div class="rb-r${e.me ? ' me' : ''}"><i>${i + 1}</i><span></span><small>${e.ft ? fmt(e.ft) : `${e.k}/${R.cp.length}`}</small></div>`).join('');
    this.box.querySelectorAll('.rb-r span').forEach((sp, i) => (sp.textContent = rk[i].name));
    this.box.querySelector('.rb-x').onclick = () => this.quit();
    if (this.endT && now > this.endT) this.clear();
  }
  navNext() {
    const R = this.R; if (!R || !this.c.nav || !this.c.navTo) return;
    const p = R.cp[this.k]; if (!p) return;
    this.c.navTo({ name: this.k === R.cp.length - 1 ? '결승선' : `체크포인트 ${this.k + 1}`, x: p[0], z: p[1], icon: '🏁' });
  }
}
