// 버스로 오프라인: 한 번 인터넷으로 켜면 게임 파일과 광주 지도를 기기에 넣어 두고, 다음부터는 인터넷 없이도 켜져요.
const CACHE = 'busro-v1', BUILD = 'bbaa015033';
const CORE = ["./", "index.html", "css/style.css?v=78f85ba8a6", "js/app.js?v=727b2ff3b4", "i18n/en_common.js", "i18n/en_road.js", "i18n/i18n.js", "i18n/portal.js", "js/data/gjmap.js?v=a35b2fe238", "js/data/gjbld2.js?v=e0640cd3c2", "js/data/gjland.js?v=337c97fa32", "js/data/gjdem.js?v=d3cc695320", "js/data/gjhwy.js?v=87471e15ac", "js/data/gjpoi.js?v=6e34479533", "js/data/rp_gwangju.js?v=0a342facae", "js/data/hw_daejeon.js?v=a6e3c1c8f2", "js/data/hw_busan.js?v=08323b1798", "js/data/hw_daegu.js?v=c538065f7a", "js/data/hw_incheon.js?v=26885e870f", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const VER = {"css/style.css":"78f85ba8a6","js/app.js":"727b2ff3b4","js/data/gjbld2.js":"e0640cd3c2","js/data/gjdem.js":"d3cc695320","js/data/gjhwy.js":"87471e15ac","js/data/gjland.js":"337c97fa32","js/data/gjmap.js":"a35b2fe238","js/data/gjpoi.js":"6e34479533","js/data/gjseoul.js":"7c07ff008a","js/data/hw_busan.js":"08323b1798","js/data/hw_daegu.js":"c538065f7a","js/data/hw_daejeon.js":"a6e3c1c8f2","js/data/hw_incheon.js":"26885e870f","js/data/rg_andong.js":"fd90c0398a","js/data/rg_ansan.js":"bff94b900c","js/data/rg_asan.js":"d8d42f68dc","js/data/rg_busan.js":"89013f545f","js/data/rg_changwon.js":"b19ac4af20","js/data/rg_cheonan.js":"bf4ad81512","js/data/rg_cheongju.js":"620463a263","js/data/rg_chuncheon.js":"de6defdd77","js/data/rg_chungju.js":"c0a3b78257","js/data/rg_daegu.js":"347eb77e50","js/data/rg_daejeon.js":"57faf94899","js/data/rg_damyang.js":"d3934db9c1","js/data/rg_donghae.js":"31726c1189","js/data/rg_dongtan.js":"114439c512","js/data/rg_gangneung.js":"854ac43611","js/data/rg_geoje.js":"994e692cdc","js/data/rg_gimcheon.js":"0ba356ee69","js/data/rg_gimhae.js":"b81dfaf74b","js/data/rg_gimpo.js":"ebe914f286","js/data/rg_gongju.js":"174ca34123","js/data/rg_goyang.js":"8ea6c3934f","js/data/rg_gumi.js":"ff68888357","js/data/rg_gunsan.js":"3b4732082e","js/data/rg_gwangyang.js":"b1d341d7cd","js/data/rg_gyeongju.js":"3d9b181321","js/data/rg_hwasun.js":"bada48d71a","js/data/rg_iksan.js":"d59c35ebeb","js/data/rg_incheon.js":"76bb33d9f3","js/data/rg_jangseong.js":"ae556efabd","js/data/rg_jeju.js":"6c8dc4149d","js/data/rg_jeongeup.js":"b6376db7d1","js/data/rg_jeonju.js":"a67d9b7bc6","js/data/rg_jinju.js":"a3ea3413d1","js/data/rg_mokpo.js":"1289939125","js/data/rg_muan.js":"23829bfb07","js/data/rg_naju.js":"d73b918c5c","js/data/rg_namwon.js":"c9d23f032c","js/data/rg_pohang.js":"3abf1456e8","js/data/rg_pyeongtaek.js":"cd3edc9899","js/data/rg_sejong.js":"d28aa4e048","js/data/rg_seogwipo.js":"385b737d43","js/data/rg_seongnam.js":"d2a546355c","js/data/rg_seosan.js":"94ce336c4d","js/data/rg_seoul.js":"8773294d7d","js/data/rg_sokcho.js":"8642b90314","js/data/rg_suncheon.js":"6a23c45d40","js/data/rg_suwon.js":"c707104b6f","js/data/rg_tongyeong.js":"30da17f900","js/data/rg_uijeongbu.js":"df2393bba5","js/data/rg_ulsan.js":"986d48eecc","js/data/rg_wonju.js":"90a16e471e","js/data/rg_yangsan.js":"c26fc3bbb2","js/data/rg_yeosu.js":"3fb87befb6","js/data/rg_yongin.js":"5b93069897","js/data/rp_busan.js":"7298b129b4","js/data/rp_cheonan.js":"fb03cb7a6a","js/data/rp_cheongju.js":"3db8d322c3","js/data/rp_daegu.js":"4d00813d8b","js/data/rp_daejeon.js":"fc84da4afe","js/data/rp_gangneung.js":"22a4df17fd","js/data/rp_gimpo.js":"722af5cdf4","js/data/rp_gumi.js":"db6a6fca70","js/data/rp_gwangju.js":"0a342facae","js/data/rp_gyeongju.js":"6c49a511f9","js/data/rp_incheon.js":"7773627973","js/data/rp_jeju.js":"21d0ccdc94","js/data/rp_jeonju.js":"64916cc1b8","js/data/rp_pohang.js":"05d71df433","js/data/rp_pyeongtaek.js":"3911286cd2","js/data/rp_sejong.js":"1376861441","js/data/rp_seogwipo.js":"4aed4e4800","js/data/rp_seoul.js":"530a29766e","js/data/rp_suncheon.js":"030e4f3765","js/data/rp_suwon.js":"f8c860f684","js/data/rp_ulsan.js":"e417ec687f","js/data/rp_wonju.js":"bc0bfd355f"}; // 지금 판의 파일 버전 (옛 판 파일 지우기용)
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
