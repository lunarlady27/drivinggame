// 다른 도시 실제 지도 만들기: OpenMapTiles(OpenFreeMap) 벡터 타일 → 게임 지도 파일 (rg_<id>.js)
// node gen.mjs <id> <이름> <lon0,lon1,lat0,lat1> [out dir]
import fs from 'fs'; import Pbf from 'pbf'; import { VectorTile } from '@mapbox/vector-tile';
const [id, ko, bb, outDir = '/tmp/rg/out'] = process.argv.slice(2);
const [lon0, lon1, lat0, lat1] = bb.split(',').map(Number);
const Z = 14, LAT0 = 35.155, LON0 = 126.885, MLAT = 110950, MLON = 91060, URL0 = fs.readFileSync('/tmp/rg/url.txt', 'utf8').trim();
const lon2x = (lon) => Math.floor((lon + 180) / 360 * 2 ** Z), lat2y = (lat) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z); };
const B = { x0: -(lon1 - LON0) * MLON, x1: -(lon0 - LON0) * MLON, z0: (lat0 - LAT0) * MLAT, z1: (lat1 - LAT0) * MLAT };
const r1 = (v) => Math.round(v * 10) / 10;
fs.mkdirSync('/tmp/rg/t', { recursive: true }); fs.mkdirSync(outDir, { recursive: true });
const jobs = []; for (let x = lon2x(lon0); x <= lon2x(lon1); x++) for (let y = lat2y(lat1); y <= lat2y(lat0); y++) jobs.push([x, y]);
{ let i = 0; const w = async () => { while (i < jobs.length) { const [x, y] = jobs[i++], f = `/tmp/rg/t/${x}_${y}.pbf`; if (fs.existsSync(f)) continue;
  for (let k = 0; k < 4; k++) { try { const r = await fetch(URL0.replace('{z}', Z).replace('{x}', x).replace('{y}', y)); if (r.status === 204 || r.status === 404) { fs.writeFileSync(f, Buffer.alloc(0)); break; } if (!r.ok) throw new Error(r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); break; } catch (e) { if (k === 3) throw new Error('tile ' + x + ',' + y + ' ' + e.message); await new Promise((s) => setTimeout(s, 800)); } } } };
  await Promise.all([w(), w(), w(), w(), w(), w()]); }

// ---- 도형 도구 ----
const clipLine = (pts, x0, x1, y0, y1) => { // 꺾은선을 사각형으로 자르기 → 조각들. 잘려서 생긴 점에는 cut 표시
  const out = []; let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else { if (r < t0) ok = false; else if (r < t1) t1 = r; } } }
    if (!ok || t0 > t1) { cur = null; continue; }
    const p0 = t0 > 0 ? [a[0] + dx * t0, a[1] + dy * t0, 1] : a, p1 = t1 < 1 ? [a[0] + dx * t1, a[1] + dy * t1, 1] : b;
    if (!cur || t0 > 0) { cur = [p0]; out.push(cur); }
    cur.push(p1); if (t1 < 1) cur = null;
  }
  return out.filter((l) => l.length > 1 && (l.length > 2 || Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) > 1e-6));
};
const clipPoly = (ring, x0, x1, y0, y1) => { // 다각형을 사각형으로 자르기 (Sutherland–Hodgman)
  let P = ring;
  for (const [ax, lim, sg] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const Q = [], inside = (p) => (p[ax] - lim) * sg >= 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b); if (ia) Q.push(a); if (ia !== ib) { const t = (lim - a[ax]) / (b[ax] - a[ax]); Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    P = Q; if (P.length < 3) return [];
  }
  return P;
};
const areaOf = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const dpLine = (pts, eps) => { // 더글라스-푀커
  const N = pts.length; if (N < 3) return pts; const keep = new Uint8Array(N); keep[0] = keep[N - 1] = 1; const st = [[0, N - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const ax = pts[a][0], az = pts[a][1], bx = pts[b][0], bz = pts[b][1], L = Math.hypot(bx - ax, bz - az) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (az - pts[i][1]) - (ax - pts[i][0]) * (bz - az)) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
};
const dpRing = (r, eps) => { if (r.length < 5) return r; let k = 0, md = -1; for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > md) { md = d; k = i; } } return dpLine(r.slice(0, k + 1), eps).slice(0, -1).concat(dpLine(r.slice(k).concat([r[0]]), eps).slice(0, -1)); };
const inB = (x, z, m = 0) => x >= B.x0 - m && x <= B.x1 + m && z >= B.z0 - m && z <= B.z1 + m;

// ---- 타일 읽기 ----
const CLS = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, minor: 5 };
const lines = [], named = [], blds = [], water = [], rail = [], pois = [];
let nT = 0;
for (const [tx, ty] of jobs) {
  const buf = fs.readFileSync(`/tmp/rg/t/${tx}_${ty}.pbf`); if (!buf.length) continue; nT++;
  const vt = new VectorTile(new Pbf(buf));
  const G = (E) => (p) => { const lon = (tx + p[0] / E) / 2 ** Z * 360 - 180, yy = Math.PI * (1 - 2 * (ty + p[1] / E) / 2 ** Z), lat = Math.atan(Math.sinh(yy)) * 180 / Math.PI; const o = [-(lon - LON0) * MLON, (lat - LAT0) * MLAT]; if (p[2]) o[2] = 1; return o; };
  const ringsOf = (ft) => ft.loadGeometry().map((r) => { const q = r.map((p) => [p.x, p.y]); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); return q; });
  const polysOf = (ft) => { const out = []; let sg = 0; for (const r of ringsOf(ft)) { if (r.length < 3) continue; const a = areaOf(r); if (!a) continue; if (!sg) sg = Math.sign(a); if (Math.sign(a) === sg) out.push({ ring: r, holes: [] }); else if (out.length) out[out.length - 1].holes.push(r); } return out; };
  let l = vt.layers.transportation;
  if (l) { const E = l.extent, g = G(E); for (let i = 0; i < l.length; i++) { const ft = l.feature(i), p = ft.properties; if (ft.type !== 2) continue; const isRail = p.class === 'rail' && (!p.subclass || p.subclass === 'rail') && p.brunnel !== 'tunnel'; const cls = CLS[p.class]; if (cls === undefined && !isRail) continue;
    for (const ln of ft.loadGeometry()) for (const pc of clipLine(ln.map((q) => [q.x, q.y]), 0, E, 0, E)) for (const c2 of clipLine(pc.map(g), B.x0, B.x1, B.z0, B.z1)) {
      if (isRail) { const s = dpLine(c2, 1.5); rail.push(s.flatMap((q) => [Math.round(q[0]), Math.round(q[1])])); continue; }
      const fl = (p.brunnel === 'bridge' ? 1 : 0) | (p.brunnel === 'tunnel' ? 2 : 0) | (p.ramp ? 4 : 0) | (p.oneway === 1 || p.oneway === -1 ? 8 : 0) | ((Math.max(-2, Math.min(5, p.layer || 0)) + 2) << 4);
      lines.push({ cls, fl, pts: p.oneway === -1 ? c2.slice().reverse() : c2 });
    } } }
  l = vt.layers.transportation_name;
  if (l) { const E = l.extent, g = G(E); for (let i = 0; i < l.length; i++) { const ft = l.feature(i), p = ft.properties, nm = p.name || p['name:nonlatin'] || p['name:latin']; if (ft.type !== 2 || !nm || CLS[p.class] === undefined) continue; for (const ln of ft.loadGeometry()) named.push({ name: nm, cls: CLS[p.class], pts: ln.map((q) => g([q.x, q.y])) }); } }
  l = vt.layers.building;
  if (l) { const E = l.extent, g = G(E); for (let i = 0; i < l.length; i++) { const ft = l.feature(i); if (ft.type !== 3) continue; for (const { ring } of polysOf(ft)) { let cx = 0, cy = 0; for (const q of ring) { cx += q[0]; cy += q[1]; } cx /= ring.length; cy /= ring.length; if (cx < 0 || cx >= E || cy < 0 || cy >= E) continue;
    const r = dpRing(ring.map(g), 0.7); if (r.length < 3) continue; const A = Math.abs(areaOf(r)); if (A < 25) continue; let gx = 0, gz = 0; for (const q of r) { gx += q[0]; gz += q[1]; } if (!inB(gx / r.length, gz / r.length)) continue;
    blds.push([Math.max(3, Math.round(ft.properties.render_height || 5)), ...r.flatMap((q) => [Math.round(q[0]), Math.round(q[1])])]); } } }
  l = vt.layers.water;
  if (l) { const E = l.extent, g = G(E); for (let i = 0; i < l.length; i++) { const ft = l.feature(i), c = ft.properties.class; if (ft.type !== 3 || ft.properties.brunnel === 'tunnel') continue; const kind = c === 'ocean' ? 'ocean' : c === 'river' || c === 'canal' || c === 'stream' ? 'river' : 'lake';
    for (const { ring, holes } of polysOf(ft)) { const cl = (r) => { const a = clipPoly(r, 0, E, 0, E); return a.length < 3 ? [] : clipPoly(a.map(g), B.x0, B.x1, B.z0, B.z1); };
      let r = cl(ring); if (r.length < 3) continue; const A = Math.abs(areaOf(r)); if (A < 150) continue;
      for (const h0 of holes) { const h = cl(h0); if (h.length < 3 || Math.abs(areaOf(h)) < 2500) continue; // 큰 섬 · 땅은 물에서 빼요: 바깥 고리와 가는 틈으로 이어서 한 고리로
        let bi = 0, bj = 0, bd = 1e18; for (let a = 0; a < r.length; a++) for (let b = 0; b < h.length; b++) { const d = (r[a][0] - h[b][0]) ** 2 + (r[a][1] - h[b][1]) ** 2; if (d < bd) { bd = d; bi = a; bj = b; } }
        r = [...r.slice(0, bi + 1), ...h.slice(bj), ...h.slice(0, bj + 1), ...r.slice(bi)]; }
      r = holes.length ? r : dpRing(r, 2); if (r.length < 3) continue; water.push([kind, ...r.flatMap((q) => [Math.round(q[0]), Math.round(q[1])])]); } } }
  l = vt.layers.poi;
  if (l) { const E = l.extent, g = G(E); for (let i = 0; i < l.length; i++) { const ft = l.feature(i), p = ft.properties; if (!p.name || ft.type !== 1) continue; const q = ft.loadGeometry()[0][0]; if (q.x < 0 || q.x >= E || q.y < 0 || q.y >= E) continue; const o = g([q.x, q.y]); if (inB(o[0], o[1])) pois.push([p.name, p.class + '/' + (p.subclass || ''), r1(o[0]), r1(o[1])]); } }
}

// ---- 길 그물 만들기 ----
// 타일 경계에서 잘린 끝점은 이웃 타일의 같은 점과 붙여요 (1.5m 안)
{ const grid = new Map(), key = (x, z) => Math.floor(x / 3) + ',' + Math.floor(z / 3);
  for (const L of lines) for (const k of [0, L.pts.length - 1]) { const p = L.pts[k]; if (!p[2]) continue; let hit = null;
    const cx = Math.floor(p[0] / 3), cz = Math.floor(p[1] / 3); for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const q of grid.get((cx + a) + ',' + (cz + b)) || []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.5) { hit = q; break; }
    if (hit) L.pts[k] = [hit[0], hit[1], 1]; else { const kk = key(p[0], p[1]); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(p); } } }
const vk = (p) => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10);
for (const L of lines) { const o = []; for (const p of L.pts) { const q = [r1(p[0]), r1(p[1])]; if (!o.length || vk(o[o.length - 1]) !== vk(q)) o.push(q); } L.pts = o; }
const use = new Map(); for (const L of lines) { if (L.pts.length < 2) continue; const seen = new Set(); L.pts.forEach((p, i) => { const k = vk(p); if (seen.has(k)) { use.set(k, 9); return; } seen.add(k); use.set(k, (use.get(k) || 0) + (i === 0 || i === L.pts.length - 1 ? 2 : 1)); }); }
const nodes = [], nid = new Map(), nodeOf = (p) => { const k = vk(p); let i = nid.get(k); if (i === undefined) { i = nodes.length; nodes.push([p[0], p[1]]); nid.set(k, i); } return i; };
// 길 이름: 이름 층의 선을 15m마다 찍어 두고, 길 조각의 가운데 근처에서 가장 가까운 이름을 골라요
const NG = new Map(); for (const N of named) for (let i = 0; i + 1 < N.pts.length; i++) { const a = N.pts[i], b = N.pts[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 12)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, kk = Math.floor(x / 20) + ',' + Math.floor(z / 20); if (!NG.has(kk)) NG.set(kk, []); NG.get(kk).push([x, z, N.name, N.cls]); } }
const nameAt = (x, z, cls) => { let best = null, bd = 12; const cx = Math.floor(x / 20), cz = Math.floor(z / 20); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of NG.get((cx + a) + ',' + (cz + b)) || []) { const d = Math.hypot(q[0] - x, q[1] - z) + (q[3] === cls ? 0 : 5); if (d < bd) { bd = d; best = q[2]; } } return best; };
const names = [], nmi = new Map(), ways = [], dup = new Set();
const along = (pts, f) => { let T = 0; for (let i = 0; i + 1 < pts.length; i++) T += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); let s = T * f; for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (s <= d || i === pts.length - 2) { const t = d ? Math.min(1, s / d) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, T]; } s -= d; } return [pts[0][0], pts[0][1], T]; };
const emit = (L, seg) => {
  if (seg.length < 2) return; const T = along(seg, 0.5)[2]; if (T < 0.5) return;
  if (vk(seg[0]) === vk(seg[seg.length - 1])) { if (seg.length < 4) return; const m = seg.length >> 1; emit(L, seg.slice(0, m + 1)); emit(L, seg.slice(m)); return; } // 고리는 둘로
  const a = nodeOf(seg[0]), b = nodeOf(seg[seg.length - 1]), mids = dpLine(seg, 0.5).slice(1, -1).map((p) => [p[0], p[1]]);
  const dk = Math.min(a, b) + '|' + Math.max(a, b) + '|' + mids.length + '|' + Math.round(T); if (dup.has(dk)) return; dup.add(dk);
  const votes = {}; for (const f of [0.25, 0.5, 0.75]) { const q = along(seg, f), n = nameAt(q[0], q[1], L.cls); if (n) votes[n] = (votes[n] || 0) + 1; }
  const nm = Object.keys(votes).sort((x, y) => votes[y] - votes[x])[0]; let ni = -1; if (nm && (votes[nm] >= 2 || T < 40)) { ni = nmi.get(nm); if (ni === undefined) { ni = names.length; names.push(nm); nmi.set(nm, ni); } }
  ways.push([L.cls, L.fl, a, b, mids, ni]);
};
for (const L of lines) { if (L.pts.length < 2) continue; let s = 0; for (let i = 1; i < L.pts.length; i++) if (i === L.pts.length - 1 || use.get(vk(L.pts[i])) >= 2) { emit(L, L.pts.slice(s, i + 1)); s = i; } }
// 큰길과 이어지지 않은 외딴 조각은 빼요 (가장 큰 덩어리만)
{ const par = nodes.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }; for (const w of ways) par[find(w[2])] = find(w[3]);
  { // 막다른 끝이 다른 길 한가운데에 딱 붙어 있으면(1.2m 안) 게임이 불러올 때 이어 주니까 같은 덩어리로 쳐요
    const deg = new Int32Array(nodes.length); for (const w of ways) { deg[w[2]]++; deg[w[3]]++; } const SG = new Map(), C = 40; let tee = 0;
    ways.forEach((w, wi) => { const P = [nodes[w[2]], ...w[4], nodes[w[3]]]; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; for (let cx = Math.floor(Math.min(a[0], b[0]) / C); cx <= Math.floor(Math.max(a[0], b[0]) / C); cx++) for (let cz = Math.floor(Math.min(a[1], b[1]) / C); cz <= Math.floor(Math.max(a[1], b[1]) / C); cz++) { const k = cx + ',' + cz; if (!SG.has(k)) SG.set(k, []); SG.get(k).push([a, b, wi]); } } });
    ways.forEach((w, wi) => { for (const n of [w[2], w[3]]) { if (deg[n] !== 1) continue; const p = nodes[n]; for (const [a, b, wj] of SG.get(Math.floor(p[0] / C) + ',' + Math.floor(p[1] / C)) || []) { if (wj === wi) continue; const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)); if (Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]) < 1.2) { par[find(n)] = find(ways[wj][2]); tee++; break; } } } });
    console.log('  tee joins', tee); }
  const sz = new Map(); for (const w of ways) sz.set(find(w[2]), (sz.get(find(w[2])) || 0) + 1); let top = -1, tn = 0; for (const [k, v] of sz) if (v > tn) { tn = v; top = k; }
  const keep = ways.filter((w) => find(w[2]) === top), map = new Map(), nn = []; for (const w of keep) for (const k of [2, 3]) { if (!map.has(w[k])) { map.set(w[k], nn.length); nn.push(nodes[w[k]]); } w[k] = map.get(w[k]); }
  console.log(id, 'tiles', nT, 'ways', ways.length, '→', keep.length, 'nodes', nn.length, 'names', names.length, 'blds', blds.length, 'water', water.length, 'rail', rail.length, 'pois', pois.length);
  const c = {}; for (const w of keep) c[w[0]] = (c[w[0]] || 0) + 1; console.log('  cls', JSON.stringify(c), 'named', keep.filter((w) => w[5] >= 0).length);
  const D = { nodes: nn, ways: keep, names, blds, water, rail: rail.filter((r) => r.length >= 4), bounds: [r1(B.x0), r1(B.x1), r1(B.z0), r1(B.z1)] };
  const txt = `// ${ko} 실제 지도 데이터 — © OpenStreetMap contributors (ODbL) · 벡터 타일 © OpenMapTiles / OpenFreeMap\nexport default ${JSON.stringify(D)};\n`;
  fs.writeFileSync(`${outDir}/rg_${id}.js`, txt); fs.writeFileSync(`/tmp/rg/poi_${id}.json`, JSON.stringify(pois)); console.log('  size', (txt.length / 1024).toFixed(0), 'KB'); }
