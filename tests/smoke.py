import sys, time, subprocess, os
from playwright.sync_api import sync_playwright
env = dict(os.environ, TA_FAST='1', PORT='3111')
srv = subprocess.Popen(['node', 'server/index.js'], env=env, cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))), stdout=subprocess.DEVNULL)
time.sleep(1.2); errs = []
stub = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'three-stub.js')).read()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); mobile = len(sys.argv) > 1 and sys.argv[1] == 'mobile'
        ctx = b.new_context(**(p.devices['Pixel 5 landscape'] if mobile else {'viewport': {'width': 1280, 'height': 720}}))
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e))); pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' else None)
        pg.route('**/three.min.js', lambda r: r.fulfill(body=stub, content_type='text/javascript'))
        pg.route('https://**', lambda r: r.abort() if 'three' not in r.request.url else r.fulfill(body=stub, content_type='text/javascript'))
        pg.goto('http://127.0.0.1:3111/'); pg.wait_for_timeout(800)
        print('menu visible:', pg.is_visible('#bSolo'))
        pg.click('#bSolo'); pg.wait_for_timeout(6500)
        print('hud visible:', pg.is_visible('#hud'), '| menu visible:', pg.is_visible('#menu'), '| cdown visible:', pg.is_visible('#cdown'), '| pauseOv:', pg.is_visible('#pauseOv'))
        if not mobile:
            pg.wait_for_timeout(500)  # (pointer-lock click removed: it crashes headless Chromium, not the game)
        pg.keyboard.press('Space'); pg.wait_for_timeout(2500)
        print('hZone:', pg.inner_text('#hZone'), '| alive:', pg.inner_text('#hAlive'), '| squad list:', pg.inner_html('#squadList').count('class="sm'))
        b.close()
finally:
    srv.terminate()
print('ERRORS:', len(errs)); [print(' ', e[:300]) for e in dict.fromkeys(errs)]
