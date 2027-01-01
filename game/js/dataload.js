// 지도 자료 불러오기
// - 보통(웹 링크): 모듈 import — 파일 이름을 그대로 적어 둬야(정적 경로) 아티팩트 서버에서도 잘 불러와져요
// - 내려받은 파일을 더블클릭해서 열 때(file://): 일반 <script>로 불러와요
const MODS = {
  gjhwy: () => import('./gjhwy.js'),
  gjmap: () => import('./gjmap.js'),
  gjbld2: () => import('./gjbld2.js'),
  gjland: () => import('./gjland.js'),
  gjdem: () => import('./gjdem.js'),
  gjseoul: () => import('./gjseoul.js'),
  hw_busan: () => import('./hw_busan.js'),
  hw_daegu: () => import('./hw_daegu.js'),
  hw_daejeon: () => import('./hw_daejeon.js'),
  hw_incheon: () => import('./hw_incheon.js'),
  rg_andong: () => import('./rg_andong.js'),
  rg_busan: () => import('./rg_busan.js'),
  rg_changwon: () => import('./rg_changwon.js'),
  rg_cheonan: () => import('./rg_cheonan.js'),
  rg_cheongju: () => import('./rg_cheongju.js'),
  rg_chuncheon: () => import('./rg_chuncheon.js'),
  rg_daegu: () => import('./rg_daegu.js'),
  rg_daejeon: () => import('./rg_daejeon.js'),
  rg_gangneung: () => import('./rg_gangneung.js'),
  rg_gimhae: () => import('./rg_gimhae.js'),
  rg_gimpo: () => import('./rg_gimpo.js'),
  rg_gumi: () => import('./rg_gumi.js'),
  rg_gunsan: () => import('./rg_gunsan.js'),
  rg_gyeongju: () => import('./rg_gyeongju.js'),
  rg_incheon: () => import('./rg_incheon.js'),
  rg_jeju: () => import('./rg_jeju.js'),
  rg_jeonju: () => import('./rg_jeonju.js'),
  rg_jinju: () => import('./rg_jinju.js'),
  rg_mokpo: () => import('./rg_mokpo.js'),
  rg_pohang: () => import('./rg_pohang.js'),
  rg_pyeongtaek: () => import('./rg_pyeongtaek.js'),
  rg_sejong: () => import('./rg_sejong.js'),
  rg_seogwipo: () => import('./rg_seogwipo.js'),
  rg_seoul: () => import('./rg_seoul.js'),
  rg_sokcho: () => import('./rg_sokcho.js'),
  rg_suncheon: () => import('./rg_suncheon.js'),
  rg_suwon: () => import('./rg_suwon.js'),
  rg_ulsan: () => import('./rg_ulsan.js'),
  rg_wonju: () => import('./rg_wonju.js'),
  rg_yeosu: () => import('./rg_yeosu.js'),
  rg_naju: () => import('./rg_naju.js'),
  rg_damyang: () => import('./rg_damyang.js'),
  rg_hwasun: () => import('./rg_hwasun.js'),
  rg_jangseong: () => import('./rg_jangseong.js'),
  rg_gwangyang: () => import('./rg_gwangyang.js'),
  rg_muan: () => import('./rg_muan.js'),
  rg_jeongeup: () => import('./rg_jeongeup.js'),
  rg_iksan: () => import('./rg_iksan.js'),
  rg_namwon: () => import('./rg_namwon.js'),
  rg_seongnam: () => import('./rg_seongnam.js'),
  rg_goyang: () => import('./rg_goyang.js'),
  rg_yongin: () => import('./rg_yongin.js'),
  rg_ansan: () => import('./rg_ansan.js'),
  rg_uijeongbu: () => import('./rg_uijeongbu.js'),
  rg_dongtan: () => import('./rg_dongtan.js'),
  rg_chungju: () => import('./rg_chungju.js'),
  rg_asan: () => import('./rg_asan.js'),
  rg_seosan: () => import('./rg_seosan.js'),
  rg_gongju: () => import('./rg_gongju.js'),
  rg_gimcheon: () => import('./rg_gimcheon.js'),
  rg_geoje: () => import('./rg_geoje.js'),
  rg_tongyeong: () => import('./rg_tongyeong.js'),
  rg_yangsan: () => import('./rg_yangsan.js'),
  rg_donghae: () => import('./rg_donghae.js'),
  rp_busan: () => import('./rp_busan.js'),
  rp_daegu: () => import('./rp_daegu.js'),
  rp_daejeon: () => import('./rp_daejeon.js'),
  rp_ulsan: () => import('./rp_ulsan.js'),
  rp_gangneung: () => import('./rp_gangneung.js'),
  rp_suncheon: () => import('./rp_suncheon.js'),
  rp_gwangju: () => import('./rp_gwangju.js'),
  rp_incheon: () => import('./rp_incheon.js'),
  rp_seoul: () => import('./rp_seoul.js'),
  rp_cheonan: () => import('./rp_cheonan.js'),
  rp_cheongju: () => import('./rp_cheongju.js'),
  rp_gimpo: () => import('./rp_gimpo.js'),
  rp_gumi: () => import('./rp_gumi.js'),
  rp_gyeongju: () => import('./rp_gyeongju.js'),
  rp_jeju: () => import('./rp_jeju.js'),
  rp_jeonju: () => import('./rp_jeonju.js'),
  rp_pohang: () => import('./rp_pohang.js'),
  rp_pyeongtaek: () => import('./rp_pyeongtaek.js'),
  rp_sejong: () => import('./rp_sejong.js'),
  rp_seogwipo: () => import('./rp_seogwipo.js'),
  rp_suwon: () => import('./rp_suwon.js'),
  rp_wonju: () => import('./rp_wonju.js'),
};
export function loadData(path) {
  const name = path.replace(/^.*\//, '').replace(/\.js$/, '');
  if (globalThis.__RK_CLASSIC) {
    return new Promise((res, rej) => {
      const D = globalThis.__RKD || (globalThis.__RKD = {});
      if (D[name]) return res(D[name]);
      const s = document.createElement('script');
      s.src = 'js/data/' + name + '.js' + (globalThis.__RKDV && globalThis.__RKDV[name] ? '?v=' + globalThis.__RKDV[name] : '');
      s.onload = () => (D[name] ? res(D[name]) : rej(new Error('지도 자료를 읽지 못했어요: ' + name)));
      s.onerror = () => rej(new Error('지도 자료 파일이 없어요: ' + name));
      document.head.appendChild(s);
    });
  }
  const f = MODS[name];
  if (!f) return Promise.reject(new Error('모르는 지도 자료: ' + name));
  // 태블릿 · 느린 인터넷에서 큰 지도 파일이 중간에 끊기면 (Failed to fetch dynamically imported module) 다시 받아요
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const retry = async (err) => {
    for (let n = 1; n <= 3; n++) {
      await wait(800 * n);
      try { return (await import(/* @vite-ignore */ new URL('./' + name + '.js?retry=' + n + '_' + Date.now(), import.meta.url).href)).default; } catch (e) { err = e; }
    }
    throw err;
  };
  return f().then((m) => m.default, retry);
}
