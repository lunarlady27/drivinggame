# 전국 나머지 시 · 군 올리기: 타일의 장소 이름에서 가 볼 곳을 골라 world.js · data.js · dataload.js · ui.js · travel.js 에 넣어요 (노선은 확인 뒤 따로)
import json, sys, re, shutil; sys.path.insert(0, '/tmp/rg'); from cities2 import C2
G = '/home/claude/drivinggame/game/js/'; plan = json.load(open('/tmp/rg/plan2.json'))
ll = lambda x, z: (round(35.155 + z / 110950, 5), round(126.885 - x / 91060, 5))
KTX = {'gokseong', 'gimje', 'miryang', 'yeongju', 'jecheon', 'nonsan', 'gyeryong', 'gyeongsan'}
W = open(G + 'world.js', encoding='utf-8').read(); D = open(G + 'data.js', encoding='utf-8').read(); L = open(G + 'dataload.js', encoding='utf-8').read(); U = open(G + 'ui.js', encoding='utf-8').read(); T = open(G + 'travel.js', encoding='utf-8').read()
defs, regs, loads, hubs, ids, names, info = [], [], [], [], [], [], {}
clean = lambda n: re.sub(r'\s*[\(（].*$', '', n).strip()
for id, ko, en, lat0, lon0, hall in C2:
    if id not in plan or f"id: '{id}', name:" in W: continue
    bb = plan[id]['bbox']; c = plan[id]['c']; pois = json.load(open(f'/tmp/rg/poi_{id}.json'))
    P = [(clean(p[0]), p[1], *ll(p[2], p[3])) for p in pois]
    P = [p for p in P if bb[0] + 0.004 < p[3] < bb[1] - 0.004 and bb[2] + 0.003 < p[2] < bb[3] - 0.003 and 1 < len(p[0]) <= 14 and not re.search(r'주차장|출구|\.|입구|정류', p[0])]
    dist = lambda a, b: (((a[0] - b[0]) * 111000) ** 2 + ((a[1] - b[1]) * 90000) ** 2) ** .5
    near = lambda L2: sorted(L2, key=lambda p: dist((p[2], p[3]), c))
    short = ko.split()[-1]
    cats = [
        near([p for p in P if p[0] == hall]),
        near([p for p in P if p[1] == 'railway/station' and (p[0] in (short, short + '역') or True)]),
        near([p for p in P if '터미널' in p[0] and '여객선' not in p[0] and not p[1].startswith('ferry')]),
        near([p for p in P if p[0].endswith('시장') and not p[0].endswith('전시장')]),
        near([p for p in P if p[1].startswith('hospital') and p[0].endswith('병원')]),
        near([p for p in P if p[1].startswith('park') and p[0].endswith('공원')]),
        near([p for p in P if re.search(r'(박물관|도서관|운동장|대학교|체육관|문화회관|문화예술회관)$', p[0])]),
        near([p for p in P if p[1].startswith('school') and re.search(r'(고등학교|중학교|초등학교)$', p[0])]),
    ]
    pl = []
    for ci, cat in enumerate(cats):
        for p in cat[:6]:
            nm = p[0] + ('역' if p[1].startswith('railway') and not p[0].endswith('역') else '')
            if any(dist((p[2], p[3]), (q[1], q[2])) < 420 or q[0] == nm for q in pl): continue
            pl.append((nm, p[2], p[3], ci)); break
        if len(pl) >= 5: break
    if not pl: pl = [(f'{ko} 읍내', round(c[0], 5), round(c[1], 5), 0)]
    rail = next((q for q in pl if q[3] == 1), None); term = next((q for q in pl if q[3] == 2), None)
    if rail: hub = (rail[0], 'rail', rail[1], rail[2])
    elif term: hub = (term[0], 'xbus', term[1], term[2])
    else: hub = (f'{ko} 시외버스 타는 곳', 'xbus', pl[0][1], pl[0][2])
    a, b = pl[0], (pl[1] if len(pl) > 1 else pl[0])
    sp = [f'{id}_a: [{a[1]}, {a[2]}, {round(a[1] + 0.0004, 5)}, {round(a[2] + 0.0012, 5)}, "{ko} · {a[0]} 앞", 1]', f'{id}_b: [{b[1]}, {b[2]}, {round(b[1] + 0.0004, 5)}, {round(b[2] + 0.0012, 5)}, "{ko} · {b[0]} 쪽", 1]']
    pls = ', '.join(f'["{q[0]}", {q[1]}, {q[2]}, 200]' for q in pl)
    defs.append(f"  {{\n    id: '{id}', name: '{ko}', mod: './rg_{id}.js', solo: true, bbox: [{bb[0]}, {bb[1]}, {bb[2]}, {bb[3]}],\n    places: [{pls}],\n    spawns: {{ {', '.join(sp)} }},\n    routes: [],\n  }},\n")
    how = '기차 · 고속버스로 와요' if hub[1] == 'rail' else '고속버스로 와요'
    regs.append(f"  {{ id: '{id}', ko: '{ko}', en: '{en}', desc: \"{' · '.join(q[0] for q in pl[:5])} — 실제 지도 ({how}, 처음 갈 때 지도를 받아요)\", spawns: ['{id}_a', '{id}_b'] }},\n")
    loads.append(f"  rg_{id}: () => import('./rg_{id}.js'),\n")
    hubs.append(f"  {{ id: '{id}_hub', name: '{hub[0]}', city: '{ko}', kind: '{hub[1]}', reg: '{id}', lat: {hub[2]}, lon: {hub[3]}, " + ('ktx: true, xbus: false' if hub[1] == 'rail' and id in KTX else 'xbus: false' if hub[1] == 'rail' else 'xbus: true') + ' },\n')
    ids.append(id); names.append(f"{id}: '{ko}'"); info[id] = {'ko': ko, 'places': [q[0] for q in pl], 'hub': hub[0], 'kind': hub[1]}
    shutil.copy(f'/tmp/rg/out/rg_{id}.js', G + f'rg_{id}.js')
a = "];\n// solo: 가까이 가도"; assert W.count(a) == 1; W = W.replace(a, ''.join(defs) + a)
a = "  { id: 'buk', ko: '북구',"; assert D.count(a) == 1; D = D.replace(a, ''.join(regs) + a)
a = "  rp_busan: () => import('./rp_busan.js'),\n"; assert L.count(a) == 1; L = L.replace(a, ''.join(loads) + a)
a = "  { id: 'seogwipo_hub',"; assert T.count(a) == 1; T = T.replace(a, ''.join(hubs) + a)
a = ", xhwy:"; i = U.index("seogwipo: '서귀포', "); j = U.index(a, i); U = U[:j] + ', ' + ', '.join(names) + U[j:]
add = ', '.join(repr(i) for i in ids)
a = ", 'xhwy'].includes(dist.id)"; assert U.count(a) == 1; U = U.replace(a, f", {add}, 'xhwy'].includes(dist.id)")
m = re.search(r"'donghae'\]\.includes\(city\)", U); assert m; U = U.replace(m.group(0), f"'donghae', {add}].includes(city)")
for f, s in [('world.js', W), ('data.js', D), ('dataload.js', L), ('ui.js', U), ('travel.js', T)]: open(G + f, 'w', encoding='utf-8').write(s)
json.dump(info, open('/tmp/rg/info2.json', 'w'), ensure_ascii=False, indent=0); print('registered', len(ids))
for k, v in list(info.items())[:6] + list(info.items())[-4:]: print(k, v)
