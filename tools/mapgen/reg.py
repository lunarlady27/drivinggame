# 새 도시를 게임에 올리기: 가 볼 곳 자리 찾기(타일의 장소 이름) → world.js · data.js · dataload.js · ui.js · travel.js 고침. python3 reg.py [--dry]
import json, sys, re, shutil; sys.path.insert(0, '/tmp/rg'); from cities import C
G = '/home/claude/drivinggame/game/js/'; dry = '--dry' in sys.argv
ll = lambda x, z: (round(35.155 + z / 110950, 5), round(126.885 - x / 91060, 5))
def find(pois, q, near=None):
    ex = [p for p in pois if p[0] == q] or ([p for p in pois if p[1].startswith('railway') and q in p[0]] if q.endswith('역') else []); cand = ex or [p for p in pois if q in p[0]]
    if not cand: return None
    if near: nx, nz = -(near[1] - 126.885) * 91060, (near[0] - 35.155) * 110950; cand.sort(key=lambda p: (p[2] - nx) ** 2 + (p[3] - nz) ** 2); 
    if near and ((cand[0][2] - nx) ** 2 + (cand[0][3] - nz) ** 2) ** .5 > 2500: return None
    return cand[0]
W = open(G + 'world.js', encoding='utf-8').read(); D = open(G + 'data.js', encoding='utf-8').read(); L = open(G + 'dataload.js', encoding='utf-8').read(); U = open(G + 'ui.js', encoding='utf-8').read(); T = open(G + 'travel.js', encoding='utf-8').read()
defs, regs, loads, hubs, ids, names = [], [], [], [], [], []
for id, ko, en, bb, hub, places, spawns in C:
    if f"id: '{id}', name:" in W: print('skip', id); continue
    pois = json.load(open(f'/tmp/rg/poi_{id}.json')); P = {}; log = []
    inb = lambda la, lo: bb[0] + 0.002 < lo < bb[1] - 0.002 and bb[2] + 0.002 < la < bb[3] - 0.002
    for nm, q, fb in places:
        p = find(pois, q, fb)
        if p: la, lo = ll(p[2], p[3]); src = 'poi:' + p[0]
        elif fb: la, lo = fb; src = 'fallback'
        else: log.append(f'{nm}:없음'); continue
        if not inb(la, lo): log.append(f'{nm}:밖'); continue
        P[nm] = (la, lo); log.append(f'{nm}:{src}')
    hn, hk, hq, hfb, ktx = hub; hp = find(pois, hq, hfb); hla, hlo = ll(hp[2], hp[3]) if hp else hfb; log.append(f'[역] {hn}:{"poi:" + hp[0] if hp else "fallback"}')
    print(id, ' '.join(log))
    sp = []
    for key, pn, lab in spawns:
        la, lo = P.get(pn) or (list(P.values())[0] if P else ((bb[2] + bb[3]) / 2, (bb[0] + bb[1]) / 2))
        sp.append(f'{key}: [{la}, {lo}, {round(la + 0.0004, 5)}, {round(lo + 0.0012, 5)}, "{ko} · {lab}", 1]')
    pl = ', '.join(f'["{n}", {a}, {o}, 200]' for n, (a, o) in P.items())
    defs.append(f"  {{\n    id: '{id}', name: '{ko}', mod: './rg_{id}.js', bbox: [{bb[0]}, {bb[1]}, {bb[2]}, {bb[3]}],\n    places: [{pl}],\n    spawns: {{ {', '.join(sp)} }},\n    routes: [],\n  }},\n")
    how = '기차 · 고속버스로 와요' if hk == 'rail' else '고속버스로 와요'
    regs.append(f"  {{ id: '{id}', ko: '{ko}', en: '{en}', desc: \"{' · '.join(list(P.keys())[:5])} — 실제 지도 ({how}, 처음 갈 때 지도를 받아요)\", spawns: [{', '.join(repr(s[0]) for s in spawns)}] }},\n")
    loads.append(f"  rg_{id}: () => import('./rg_{id}.js'),\n")
    hubs.append(f"  {{ id: '{id}_hub', name: '{hn}', city: '{ko}', kind: '{hk}', reg: '{id}', lat: {hla}, lon: {hlo}, " + ('ktx: true, xbus: false' if hk == 'rail' and ktx else 'xbus: false' if hk == 'rail' else 'xbus: true') + ' },\n')
    ids.append(id); names.append(f"{id}: '{ko}'")
    if not dry: shutil.copy(f'/tmp/rg/out/rg_{id}.js', G + f'rg_{id}.js')
if dry or not ids: sys.exit()
a = "];\n// 다른 도시 실제 노선 (오픈스트리트맵): 목록 합치고, 노선 자료 파일 연결"; assert W.count(a) == 1; W = W.replace(a, ''.join(defs) + a)
a = "  { id: 'buk', ko: '북구',"; assert D.count(a) == 1; D = D.replace(a, ''.join(regs) + a)
a = "  rp_busan: () => import('./rp_busan.js'),\n"; assert L.count(a) == 1; L = L.replace(a, ''.join(loads) + a)
a = "  { id: 'seogwipo_hub',"; assert T.count(a) == 1; T = T.replace(a, ''.join(hubs) + a)
a = "seogwipo: '서귀포', xhwy:"; assert U.count(a) == 1; U = U.replace(a, "seogwipo: '서귀포', " + ', '.join(names) + ", xhwy:")
add = ', '.join(repr(i) for i in ids)
a = "'sokcho', 'seogwipo', 'xhwy'].includes(dist.id)"; assert U.count(a) == 1; U = U.replace(a, f"'sokcho', 'seogwipo', {add}, 'xhwy'].includes(dist.id)")
a = "'sokcho', 'seogwipo'].includes(city)"; assert U.count(a) == 1; U = U.replace(a, f"'sokcho', 'seogwipo', {add}].includes(city)")
for f, s in [('world.js', W), ('data.js', D), ('dataload.js', L), ('ui.js', U), ('travel.js', T)]: open(G + f, 'w', encoding='utf-8').write(s)
print('registered', len(ids))
