# 배포용 마무리: 함께하기 숨김 · HANPAN 링크 빼기, 파일 버전 표시
import sys, os, re, hashlib, json
g = sys.argv[1]
md = lambda p: hashlib.md5(open(p,'rb').read()).hexdigest()[:10]
ip = os.path.join(g, 'index.html'); s = open(ip, encoding='utf-8').read()
s = re.sub(r'<style>\[data-go="mp"\],#s-mp\{display:none!important\}</style>\n', '', s)
s = re.sub(r'<a href="\.\./index\.html" id="hanpanHome".*?</a>\n?', '', s)
s = s.replace('href="css/style.css"', 'href="css/style.css?v=%s"' % md(os.path.join(g, 'css/style.css')))
dv = {f[:-3]: md(os.path.join(g, 'js/data', f)) for f in sorted(os.listdir(os.path.join(g, 'js/data')))}
av = md(os.path.join(g, 'js/app.js'))
s = s.replace('<script>window.__RK_CLASSIC = 1; ', '<script>window.__RK_CLASSIC = 1; window.__RKV = "%s"; window.__RKDV = %s; ' % (av, json.dumps(dv, separators=(',', ':')).replace('":"', '":"').replace(',', ',')), 1)
s = s.replace('s.src = "js/app.js";', 's.src = "js/app.js?v=%s";' % av, 1)
open(ip, 'w', encoding='utf-8').write(s)
print('app', av)
