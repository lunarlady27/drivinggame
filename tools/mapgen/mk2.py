# 전국 나머지 시 · 군 지도 만들기: 가운데 찾기 → 범위 → 겹침 확인 → 지도 파일. 결과는 plan2.json
import json, re, subprocess, sys; sys.path.insert(0, '/tmp/rg'); from cities2 import C2
W = open('/home/claude/drivinggame/game/js/world.js', encoding='utf-8').read()
boxes = [tuple(map(float, m.split(','))) for m in re.findall(r"bbox: \[([0-9., ]+)\]", W)]
boxes += [(126.885, 127.16, 37.455, 37.58), (126.66, 127.02, 35.07, 35.26)]  # 서울 · 광주 본 지도
plan = json.load(open('/tmp/rg/plan2.json')) if len(sys.argv) > 1 and sys.argv[1] == 'resume' else {}
for b in plan.values(): boxes.append(tuple(b['bbox']))
def over(a, b, m=0.001): return a[0] < b[1] - m and b[0] < a[1] - m and a[2] < b[3] - m and b[2] < a[3] - m
for id, ko, en, lat, lon, hall in C2:
    if id in plan: continue
    try:
        pr = json.loads(subprocess.run(['node', '/tmp/rg/probe.mjs', str(lat), str(lon), hall], capture_output=True, text=True, timeout=300).stdout.strip().split('\n')[-1])
    except Exception as e: print(id, 'probe fail', e); continue
    c = pr['hall'] or pr['peak'] or [lat, lon]
    # 관청이 읍내 가장자리에 있으면 길이 많은 쪽으로 조금 당겨요
    if pr['hall'] and pr['peak']: c = [c[0] * 0.65 + pr['peak'][0] * 0.35, c[1] * 0.65 + pr['peak'][1] * 0.35]
    hx, hy = 0.036, 0.024; bb = None
    for k in (1, 0.85, 0.7):
        t = (round(c[1] - hx * k, 3), round(c[1] + hx * k, 3), round(c[0] - hy * k, 3), round(c[0] + hy * k, 3))
        if not any(over(t, b) for b in boxes): bb = t; break
    if not bb:
        # 겹치는 쪽에서 밀어 보기
        for dx, dy in ((0.02, 0), (-0.02, 0), (0, 0.015), (0, -0.015), (0.03, 0), (-0.03, 0), (0, 0.025), (0, -0.025)):
            t = (round(c[1] + dx - hx * 0.8, 3), round(c[1] + dx + hx * 0.8, 3), round(c[0] + dy - hy * 0.8, 3), round(c[0] + dy + hy * 0.8, 3))
            if not any(over(t, b) for b in boxes): bb = t; break
    if not bb: print(id, ko, 'SKIP 겹침'); continue
    r = subprocess.run(['node', '/tmp/rg/gen.mjs', id, ko, ','.join(map(str, bb))], capture_output=True, text=True, timeout=400)
    m = re.search(r"→ (\d+) nodes (\d+) names (\d+) blds (\d+) water (\d+) rail (\d+) pois (\d+)", r.stdout)
    if not m: print(id, 'gen fail', r.stdout[-200:], r.stderr[-200:]); continue
    ways = int(m.group(1))
    if ways < 150: print(id, ko, 'SKIP 길이 너무 적음', ways); continue
    boxes.append(bb); plan[id] = {'bbox': bb, 'hall': pr['hall'], 'c': c, 'ways': ways, 'names': int(m.group(3)), 'blds': int(m.group(4)), 'pois': int(m.group(7))}
    print(id, ko, bb, 'hall' if pr['hall'] else 'peak', 'ways', ways, 'names', m.group(3), 'blds', m.group(4), 'pois', m.group(7), flush=True)
    json.dump(plan, open('/tmp/rg/plan2.json', 'w'), ensure_ascii=False)
print('done', len(plan))
