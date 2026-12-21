# 오프라인(인터넷 없이) 켜기: 서비스 워커 · 홈 화면 앱 정보 · 아이콘을 배포 폴더에 만들어 넣어요
#   python3 tools/offline.py <배포 폴더(…/hanpandrive)>     (finish.py 다음에 실행)
# - 한 번 인터넷으로 켜면 게임 파일 + 광주 지도(약 15MB)를 기기에 저장 → 다음부터 인터넷 없이도 켜짐
# - 다른 도시 지도는 인터넷이 될 때 한 번 가 본 곳만 저장돼요
import sys, os, re, json, hashlib
from PIL import Image, ImageDraw
g = sys.argv[1]
ip = os.path.join(g, 'index.html'); s = open(ip, encoding='utf-8').read()
av = re.search(r'window\.__RKV = "([0-9a-f]+)"', s).group(1)
dv = json.loads(re.search(r'window\.__RKDV = (\{.*?\});', s).group(1))
cv = re.search(r'css/style\.css\?v=([0-9a-f]+)', s).group(1)
CORE_DATA = ['gjmap', 'gjbld2', 'gjland', 'gjdem', 'gjhwy', 'gjpoi', 'rp_gwangju', 'hw_daejeon', 'hw_busan', 'hw_daegu', 'hw_incheon']
i18n = sorted(set(re.findall(r'src="\./(i18n/[a-z_0-9]+\.js)"', s)))
core = ['./', 'index.html', 'css/style.css?v=' + cv, 'js/app.js?v=' + av] + i18n + ['js/data/%s.js?v=%s' % (n, dv[n]) for n in CORE_DATA if n in dv] + ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']
ver = {'css/style.css': cv, 'js/app.js': av}; ver.update({'js/data/%s.js' % n: v for n, v in dv.items()})
sw = r'''// 버스로 오프라인: 한 번 인터넷으로 켜면 게임 파일과 광주 지도를 기기에 넣어 두고, 다음부터는 인터넷 없이도 켜져요.
const CACHE = 'busro-v1', BUILD = '__BUILD__';
const CORE = __CORE__;
const VER = __VER__; // 지금 판의 파일 버전 (옛 판 파일 지우기용)
const abs = (u) => new URL(u, self.registration.scope).href;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const u of CORE) { try { if (u === './' || u === 'index.html' || !(await c.match(abs(u)))) { const r = await fetch(abs(u), { cache: 'no-cache' }); if (r.ok) await c.put(abs(u), r); } } catch (err) { /* 인터넷이 끊기면 다음에 이어서 */ } }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    await self.clients.claim();
    const c = await caches.open(CACHE), keys = await c.keys(), scope = self.registration.scope;
    for (const k of keys) { // 옛 판 파일 지우기 (같은 파일인데 버전이 다른 것)
      if (!k.url.startsWith(scope)) continue; const u = new URL(k.url), p = u.href.slice(scope.length).split('?')[0], v = u.searchParams.get('v');
      if (v && VER[p] && VER[p] !== v) await c.delete(k);
    }
    let ok = true; for (const u of CORE) if (!(await c.match(abs(u)))) { ok = false; break; }
    const cl = await self.clients.matchAll({ includeUncontrolled: true });
    for (const w of cl) w.postMessage({ type: ok ? 'offline-ready' : 'offline-partial', v: BUILD });
  })());
});
self.addEventListener('message', (e) => { // 화면에서 '준비됐니?' 하고 물어볼 때
  if (e.data === 'offline?') e.waitUntil((async () => { const c = await caches.open(CACHE); let n = 0; for (const u of CORE) if (await c.match(abs(u))) n++; e.source && e.source.postMessage({ type: n === CORE.length ? 'offline-ready' : 'offline-partial', v: BUILD, n, of: CORE.length }); })());
});
const put = async (req, res) => { try { if (res && (res.ok || res.type === 'opaque')) { const c = await caches.open(CACHE); await c.put(req, res.clone()); } } catch (err) { /* 저장 공간이 모자라면 그냥 넘어감 */ } return res; };
const netFirst = async (req) => { // 첫 화면: 인터넷이 되면 새 판, 안 되면 저장해 둔 판
  const key = abs('index.html');
  try { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000); const res = await fetch(req, { signal: ctl.signal }); clearTimeout(t); if (res.ok) { const c = await caches.open(CACHE); await c.put(key, res.clone()); } return res; }
  catch (err) { const c = await caches.open(CACHE); return (await c.match(key)) || (await c.match(abs('./'))) || Response.error(); }
};
const cacheFirst = async (req) => { // 버전이 붙은 파일 (게임 코드 · 지도): 저장된 게 있으면 그걸로
  const c = await caches.open(CACHE), hit = await c.match(req); if (hit) return hit;
  try { return await put(req, await fetch(req)); } catch (err) { return (await c.match(req, { ignoreSearch: true })) || Response.error(); }
};
const swr = async (req) => { // 그 밖의 파일 · 글꼴: 저장된 걸 바로 쓰고 뒤에서 새로 받아 둠
  const c = await caches.open(CACHE), hit = await c.match(req), net = fetch(req).then((res) => put(req, res)).catch(() => null);
  return hit || (await net) || Response.error();
};
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (!url.href.startsWith(self.registration.scope)) return;
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) return e.respondWith(netFirst(req));
    if (url.searchParams.get('v')) return e.respondWith(cacheFirst(req));
    return e.respondWith(swr(req));
  }
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.host)) e.respondWith(swr(req));
});
'''
build = hashlib.md5((av + cv + json.dumps(dv, sort_keys=True)).encode()).hexdigest()[:10]
sw = sw.replace('__BUILD__', build).replace('__CORE__', json.dumps(core, ensure_ascii=False)).replace('__VER__', json.dumps(ver, separators=(',', ':')))
open(os.path.join(g, 'sw.js'), 'w', encoding='utf-8').write(sw)
json.dump({'name': '버스로 — 우리 동네 버스 운전', 'short_name': '버스로', 'start_url': './', 'scope': './', 'display': 'fullscreen', 'orientation': 'landscape', 'background_color': '#0f1720', 'theme_color': '#0f1720', 'lang': 'ko',
           'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any maskable'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]},
          open(os.path.join(g, 'manifest.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False)
# 아이콘: 초록 바탕에 하얀 버스 (직접 그린 단순한 그림)
def icon(n):
    k = n / 512; im = Image.new('RGB', (n, n), '#17876f'); d = ImageDraw.Draw(im); R = lambda a: [int(v * k) for v in a]
    d.rounded_rectangle(R([86, 150, 426, 362]), int(34 * k), fill='#ffffff')           # 차체
    d.rectangle(R([86, 268, 426, 300]), fill='#f2a51c')                                   # 띠
    for x in (112, 196, 280): d.rounded_rectangle(R([x, 178, x + 70, 248]), int(8 * k), fill='#123c4a')  # 창문
    d.rounded_rectangle(R([362, 178, 406, 330]), int(8 * k), fill='#123c4a')            # 앞문
    for x in (160, 352): d.ellipse(R([x - 40, 322, x + 40, 402]), fill='#1b1f24'); d.ellipse(R([x - 16, 346, x + 16, 378]), fill='#cfd6dc')
    return im
icon(192).save(os.path.join(g, 'icon-192.png')); icon(512).save(os.path.join(g, 'icon-512.png'))
# 첫 화면에 등록 코드 넣기 (배포 판에만 — 아티팩트 판에는 안 들어가요)
inj = '''<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#0f1720"><meta name="mobile-web-app-capable" content="yes"><link rel="apple-touch-icon" href="icon-192.png">
<script>
(function () { // 📴 오프라인: 게임 파일 · 광주 지도를 기기에 저장 (https 에서만)
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || /^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname))) return;
  var say = function (t) { try { var b = document.createElement('div'); b.textContent = t; b.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99999;background:#0f1720;color:#fff;border:1px solid #36d1c4;border-radius:999px;padding:9px 16px;font:700 14px sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4);max-width:92vw;text-align:center'; document.body.appendChild(b); setTimeout(function () { b.remove(); }, 7000); } catch (e) {} };
  navigator.serviceWorker.addEventListener('message', function (e) {
    var d = e.data || {}; window.__busroOffline = d.type === 'offline-ready';
    if (d.type === 'offline-ready') { var k = 'busro_off'; try { if (localStorage.getItem(k) !== d.v) { localStorage.setItem(k, d.v); say('📴 오프라인 준비 끝! 이제 인터넷 없이도 켤 수 있어요 (광주 지도)'); } } catch (err) {} }
  });
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').then(function (r) { window.__busroSW = r; navigator.serviceWorker.ready.then(function (rr) { setTimeout(function () { rr.active && rr.active.postMessage('offline?'); }, 4000); }); }).catch(function () {}); });
  if (!navigator.onLine) window.addEventListener('load', function () { setTimeout(function () { say('📴 인터넷 없이 켰어요 — 저장해 둔 지도로 달려요 (친구랑 같이 · 구름 저장은 쉬어요)'); }, 1500); });
})();
</script>
'''
if 'manifest.webmanifest' not in s: s = s.replace('</head>', inj + '</head>', 1); open(ip, 'w', encoding='utf-8').write(s)
print('offline', build, 'core', len(core), 'files', round(sum(os.path.getsize(os.path.join(g, u.split('?')[0])) for u in core if u not in ('./',)) / 1e6, 1), 'MB')
