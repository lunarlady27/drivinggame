// 🎛 고르기 판: 버스 태블릿 화면 · 자율주행 방식을 누르는 즉시 바꿔요 (달리는 화면을 보면서)
import { VIEWS, PRESETS, layOf, SKINS } from './tabviews.js';
import { MAP_TH } from './maplook.js';
import { STYLES } from './autodrive.js';
import { MOUNTS, mountName, TAB_COL } from './bustab.js';

const $ = (q, r = document) => r.querySelector(q);
let el = null, api = null, tab = 'tablet';
export const pickOpen = () => !!el;
export function closePick() { if (!el) return; const e = el; el = null; e.classList.add('out'); setTimeout(() => e.remove(), 180); if (api && api.onClose) api.onClose(); }

// a: { S, save, autod, toast, bus(버스 운전석인가), apply(무엇), onClose, bigMap, engage }
export function openPick(a, which) {
  api = a; tab = which || (a.bus ? 'tablet' : 'auto'); if (tab === 'tablet' && !a.bus) tab = 'auto';
  if (!el) { el = document.createElement('div'); el.id = 'pick'; $('#hud').appendChild(el); for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }); }
  render();
}
const chips = (g, list, cur) => `<div class="pk-chips">${list.map(([v, n, s]) => `<button data-g="${g}" data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${n}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
const mini = (o) => { const L = layOf(o), v = (k) => { const q = VIEWS.find((x) => x[0] === k); return q ? q[2] : ''; }; return `<i class="mini ${L.full ? 'full' : ''}"><b>${v(L.l)}</b>${L.full ? '' : `<b>${v(L.r)}</b>`}</i>`; };

function render() {
  if (!el) return; const S = api.S, sy = $('.pk-body', el) ? $('.pk-body', el).scrollTop : 0;
  const L = layOf(S.settings.tab), A = S.settings.ad || {}, same = (o) => { const q = layOf(o); return q.full === L.full && q.l === L.l && q.r === L.r; };
  const tabs = `<div class="pk-tabs">${api.bus ? `<button data-t="tablet" class="${tab === 'tablet' ? 'on' : ''}">🖥 태블릿 화면</button>` : ''}<button data-t="auto" class="${tab === 'auto' ? 'on' : ''}">🤖 자율주행</button><button data-x class="x" title="닫기">✕</button></div>`;
  const dot = (c, c2) => `<i class="dot" style="background:${c2 ? `linear-gradient(135deg, ${c} 50%, ${c2} 50%)` : c}"></i>`;
  const tablet = () => `<h4>지도 모양</h4>${chips('map', [['', '🔄 자동', '낮엔 밝게 · 밤엔 어둡게'], ...Object.entries(MAP_TH).map(([k, m]) => [k, `${dot(m.land, m.route)}${m.n}`])], S.settings.mapTh || '')}
    <h4>한 번에 고르기</h4><div class="pk-pre">${PRESETS.map(([id, n, o]) => `<button data-pre="${id}" class="${same(o) ? 'on' : ''}">${mini(o)}<span>${n}</span></button>`).join('')}</div>
    <h4>왼쪽 화면</h4>${chips('l', VIEWS.filter((v) => v[3]).map((v) => [v[0], `${v[2]} ${v[1]}`]), L.full ? '' : L.l)}
    <h4>오른쪽 화면</h4>${chips('r', VIEWS.filter((v) => v[4]).map((v) => [v[0], `${v[2]} ${v[1]}`]), L.full ? '' : L.r)}
    <h4>화면 전체에 하나만</h4>${chips('f', VIEWS.filter((v) => v[5]).map((v) => [v[0], `${v[2]} ${v[1]}`]), L.full)}
    <h4>화면 색</h4>${chips('skin', Object.entries(SKINS).map(([k, m]) => [k, `${dot(m[1], m[5])}${m[0]}`]), S.settings.tabSkin || 'navy')}
    <h4>태블릿 모양</h4>${chips('pos', [['', '이 버스 그대로', mountName(api.busId)], ...Object.entries(MOUNTS).map(([k, m]) => [k, m.n])], S.settings.tabPos || '')}
    <h4>테두리 색</h4>${chips('col', TAB_COL.map(([k, n, c]) => [k, `${dot(c)}${n}`]), S.settings.tabCol || '')}
    <h4>태블릿 크기</h4>${chips('size', [[0.85, '작게'], [1, '보통'], [1.15, '크게']], S.settings.tabSize || 1)}
    <p>깜빡이를 켜면 오른쪽 칸에 옆 카메라가 잠깐 떠요. 내비 지도를 빼면 길 안내는 화면 위 카드로 나와요.</p>`;
  const aeb = S.settings.aeb === false ? 'off' : S.settings.aebLv || 'std';
  const auto = () => `<button data-go class="pk-go ${api.autod.mode === 2 ? 'stop' : ''}">${api.autod.mode === 2 ? '■ 자율주행 끄기' : '▶ 자율주행 켜기'}</button>
    <h4>운전 방식</h4>${chips('style', [['easy', '편안하게', '살살 · 천천히'], ['std', '보통', '실제 기사님처럼'], ['fast', '빠르게', '힘차게 출발']], A.style || 'std')}
    <h4>달리는 속도</h4>${chips('ofs', [[-10, '제한속도 −10'], [0, '제한속도대로'], [10, '제한속도 +10']], api.autod.manual ? 'own' : +A.ofs || 0)}
    <h4>앞차와 거리</h4>${chips('gap', [[0, '가깝게'], [1, '조금 가깝게'], [2, '보통'], [3, '멀리']], api.autod.gapI)}
    <h4>느린 앞차 추월</h4>${chips('pass', [[1, '추월해요'], [0, '뒤를 따라가요']], A.pass === false ? 0 : 1)}
    ${api.bus ? `<h4>정류장</h4>${chips('stop', [[1, '알아서 서고 문 열기'], [0, '그냥 지나가기', '내가 직접 세워요']], A.stop === false ? 0 : 1)}` : ''}
    <h4>브레이크를 밟으면</h4>${chips('brk', [['off', '자율주행 꺼짐'], ['hold', '잠깐 멈췄다 이어 가기']], A.brk || 'off')}
    <h4>충돌방지 <em>직접 운전할 때도</em></h4>${chips('aeb', [['off', '끔'], ['late', '늦게', '정말 급할 때만'], ['std', '보통'], ['early', '빨리', '미리 조심']], aeb)}
    <p>주황불은 편하게 설 수 있을 때만 서고, 급하게 밟아야 하면 그대로 지나가요.</p>`;
  el.innerHTML = `${tabs}<div class="pk-body">${tab === 'tablet' ? tablet() : auto()}</div>`;
  $('.pk-body', el).scrollTop = sy; el.classList.toggle('t', tab === 'tablet');
}
function pick(g, v) {
  const S = api.S, st = S.settings;
  if (g === 'l' || g === 'r') { const L = layOf(st.tab), o = L.full ? { l: 'nav', r: 'disp' } : { l: L.l, r: L.r }; o[g] = v; if (o.l === o.r) o[g === 'l' ? 'r' : 'l'] = g === 'l' ? 'disp' : 'nav'; st.tab = o; api.apply('tab'); }
  else if (g === 'pos') { st.tabPos = v; api.apply('tab'); }
  else if (g === 'map') { st.mapTh = v; api.apply('tab'); }
  else if (g === 'skin') { st.tabSkin = v; api.apply('tab'); }
  else if (g === 'col') { st.tabCol = v; api.apply('tab'); }
  else if (g === 'size') { st.tabSize = +v; api.apply('tab'); }
  else if (g === 'f') { st.tab = { full: v }; api.apply('tab'); }
  else if (g === 'aeb') { st.aeb = v !== 'off'; if (v !== 'off') st.aebLv = v; }
  else if (g === 'gap') { api.autod.gapI = +v; (st.ad || (st.ad = {})).gap = +v; }
  else { const A = st.ad || (st.ad = {}); if (g === 'ofs') { A.ofs = +v; api.autod.apManual = 0; if (api.autod.mode === 2) api.autod.autoSpd = true; } else if (g === 'pass' || g === 'stop') A[g] = v === '1'; else A[g] = v; }
  api.save(); render();
}
document.addEventListener('click', (e) => {
  if (!el || !el.contains(e.target)) return; const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x !== undefined) return closePick();
  if (b.dataset.t) { tab = b.dataset.t; return render(); }
  if (b.dataset.go !== undefined) { api.engage(); return setTimeout(render, 30); }
  if (b.dataset.pre) { const p = PRESETS.find((q) => q[0] === b.dataset.pre); api.S.settings.tab = { ...p[2] }; api.apply('tab'); api.save(); return render(); }
  if (b.dataset.g) pick(b.dataset.g, b.dataset.v);
});
export const styleName = (k) => (STYLES[k] || STYLES.std).n;
