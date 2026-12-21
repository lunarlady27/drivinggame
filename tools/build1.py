import sys, os, shutil
sys.path.insert(0, '/home/claude/drivinggame')
import build as B
B.ROOT = '/home/claude/drivinggame'
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/out'
if os.path.exists(out): shutil.rmtree(out)
os.makedirs(out)
src, folder, en, menu, pause, hide = B.GAMES[0]
shutil.copytree(B.VENDOR, os.path.join(out, 'vendor'))
g = os.path.join(out, folder)
B.copy_game(src, g)
B.ensure_menu_attr(os.path.join(g, 'index.html'), menu)
B.patch_html(os.path.join(g, 'index.html'), vendor='../vendor/', sdk=False, home=B.HOME, hide=hide, pause=pause, strip_brand=False)
B.make_classic(g, B.VENDOR)
shutil.rmtree(os.path.join(out, 'vendor'))
print('built', g)
