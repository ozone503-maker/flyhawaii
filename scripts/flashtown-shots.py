# FlashTown from above (real aerial photo, Brobots Space Factory label) and a job board.
#   npm run build && npx vite preview --port 4183 --strictPort
#   python3 scripts/flashtown-shots.py http://localhost:4183 [suffix] [extra query]
# e.g. a "before" without the photo: python3 scripts/flashtown-shots.py http://localhost:4183 before noaerial
import sys, time, os
from playwright.sync_api import sync_playwright
url = sys.argv[1].rstrip('/')
suffix = sys.argv[2] if len(sys.argv) > 2 else 'after'
extra = ('&' + sys.argv[3]) if len(sys.argv) > 3 else ''
D = os.environ.get('FH_SHOTS', '/workspace/flyhawaii/shots/')
os.makedirs(D, exist_ok=True)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'{url}/?debug&time=11&mode=deliver{extra}')
    pg.wait_for_function("!document.getElementById('startBtn').disabled", timeout=180000)
    if pg.is_visible('#splash'): pg.click('#splash'); time.sleep(1.2)
    pg.click('#startBtn'); time.sleep(0.8)
    pg.click('#selGo'); time.sleep(1.0)
    board_html = None
    # hide the board for the aerial views
    pg.evaluate("""() => { const f = window.__fh; document.getElementById('jobBoard').classList.add('hidden'); document.body.classList.remove('jobboard'); f.board.open = false; }""")
    def cam(p, l):
        pg.evaluate("([p, l]) => window.__fh.setDebugCam({ p, l })", [p, l])
    w = pg.evaluate("""() => { const f = window.__fh, w = f.toWorld(19.48148, -155.098468); return { x: w.x, z: w.y, y: f.groundY(w.x, w.y) }; }""")
    x, z, y = w['x'], w['z'], w['y']
    # let chunks and trees settle near the pad
    cam([x, y + 8, z + 0.01], [x, y, z]); time.sleep(12)
    shots = [
        ('flashtown-top-' + suffix, [x, y + 7.5, z + 0.01], [x, y, z]),
        ('flashtown-oblique-' + suffix, [x + 2.5, y + 4.0, z + 7.5], [x, y, z]),
        ('flashtown-wide-' + suffix, [x + 6, y + 9, z + 22], [x, y, z]),
    ]
    for name, cp, lp in shots:
        pg.evaluate("(v) => { window.__fh.ufo.group.visible = v; }", 'top' not in name)
        cam(cp, lp); time.sleep(4)
        pg.screenshot(path=os.path.join(D, name + '.png'))
    info = pg.evaluate("""() => { const a = window.__fh.aerial; return a ? { visible: a.mesh.visible, hasMap: !!a.mesh.material.map, rect: a.rect } : null; }""")
    print('aerial', info)
    # job board with live offers from the FlashTown pad
    pg.evaluate("window.__fh.setDebugCam(null); window.__fh.ufo.group.visible = true")
    board = pg.evaluate("""() => {
      const f = window.__fh;
      // a typical board: reroll until it shows the usual mix (two or more Fruity Puppy runs)
      for (let i = 0; i < 30; i++) {
        f.board.offers = f.makeOffers(f.destLib.list, { lat: 19.48148, lon: -155.098468 }, Math.random, { regulars: f.regulars });
        if (f.board.offers.filter((o) => /fruity puppy/i.test(o.pkg)).length >= 2) break;
      }
      f.board.open = true; f.renderJobBoard();
      document.getElementById('jobBoard').classList.remove('hidden'); document.body.classList.add('jobboard');
      return f.board.offers.map(o => o.pkg + ' | ' + o.from.name + ' > ' + o.to.name);
    }""")
    print('board', board)
    time.sleep(1)
    pg.screenshot(path=os.path.join(D, 'jobboard-fruity-' + suffix + '.png'))
    print('errors', errs)
    b.close()
