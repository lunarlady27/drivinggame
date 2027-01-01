// 도시 가운데 찾기: node probe.mjs <lat> <lon> <관청 이름> → {hall:[lat,lon]|null, peak:[lat,lon], n}
import fs from 'fs'; import Pbf from 'pbf'; import { VectorTile } from '@mapbox/vector-tile';
const [lat0, lon0, hallName] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const Z = 14, URL0 = fs.readFileSync('/tmp/rg/url.txt', 'utf8').trim(), DX = 0.05, DY = 0.036;
const lon2x = (lon) => Math.floor((lon + 180) / 360 * 2 ** Z), lat2y = (lat) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z); };
const jobs = []; for (let x = lon2x(lon0 - DX); x <= lon2x(lon0 + DX); x++) for (let y = lat2y(lat0 + DY); y <= lat2y(lat0 - DY); y++) jobs.push([x, y]);
{ let i = 0; const w = async () => { while (i < jobs.length) { const [x, y] = jobs[i++], f = `/tmp/rg/t/${x}_${y}.pbf`; if (fs.existsSync(f)) continue;
  for (let k = 0; k < 4; k++) { try { const r = await fetch(URL0.replace('{z}', Z).replace('{x}', x).replace('{y}', y)); if (r.status === 204 || r.status === 404) { fs.writeFileSync(f, Buffer.alloc(0)); break; } if (!r.ok) throw new Error(r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); break; } catch (e) { if (k === 3) throw e; await new Promise((s) => setTimeout(s, 800)); } } } };
  await Promise.all([w(), w(), w(), w(), w(), w(), w(), w()]); }
const cell = new Map(); let hall = null, hd = 1e9, n = 0;
for (const [tx, ty] of jobs) { const buf = fs.readFileSync(`/tmp/rg/t/${tx}_${ty}.pbf`); if (!buf.length) continue; const vt = new VectorTile(new Pbf(buf));
  const LL = (E, p) => { const lon = (tx + p.x / E) / 2 ** Z * 360 - 180, yy = Math.PI * (1 - 2 * (ty + p.y / E) / 2 ** Z); return [Math.atan(Math.sinh(yy)) * 180 / Math.PI, lon]; };
  let l = vt.layers.poi; if (l) for (let i = 0; i < l.length; i++) { const f = l.feature(i); if (f.type !== 1 || f.properties.name !== hallName) continue; const q = LL(l.extent, f.loadGeometry()[0][0]), d = Math.hypot((q[0] - lat0) * 111, (q[1] - lon0) * 90); if (d < hd && d < 6) { hd = d; hall = q; } }
  l = vt.layers.transportation; if (l) for (let i = 0; i < l.length; i++) { const f = l.feature(i), c = f.properties.class; if (f.type !== 2 || !(c === 'minor' || c === 'tertiary' || c === 'secondary')) continue; for (const ln of f.loadGeometry()) for (const p of ln) { if (p.x < 0 || p.x >= l.extent || p.y < 0 || p.y >= l.extent) continue; const q = LL(l.extent, p), k = Math.round(q[0] / 0.004) + ',' + Math.round(q[1] / 0.005); cell.set(k, (cell.get(k) || 0) + 1); n++; } } }
let best = null, bs = -1; for (const [k] of cell) { const [a, b] = k.split(',').map(Number); let s = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) s += cell.get((a + i) + ',' + (b + j)) || 0; const la = a * 0.004, lo = b * 0.005; if (Math.abs(la - lat0) > DY * 0.8 || Math.abs(lo - lon0) > DX * 0.8) continue; if (s > bs) { bs = s; best = [la, lo]; } }
console.log(JSON.stringify({ hall, peak: best, n }));
