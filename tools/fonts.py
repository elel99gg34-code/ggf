#!/usr/bin/env python3
"""게임이 실제로 쓰는 글자만 골라 폰트를 woff2로 줄인다.

    python3 tools/fonts.py [원본 TTF를 둘 폴더]

원본은 Google Fonts 저장소(SIL OFL 1.1)에서 받는다. fonttools, brotli 필요.
"""
import glob, os, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.fontsrc')
BASE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
FONTS = {
    'dokdo': ('eastseadokdo/EastSeaDokdo-Regular.ttf', 'ko'),
    'yuji': ('yujiboku/YujiBoku-Regular.ttf', 'han'),
    'song': ('songmyung/SongMyung-Regular.ttf', 'ko'),
    'gowun': ('gowunbatang/GowunBatang-Regular.ttf', 'ko'),
    'gowunb': ('gowunbatang/GowunBatang-Bold.ttf', 'ko'),
}

def used():
    s = set(chr(c) for c in range(0x20, 0x7F)) | set('·…—–‘’“”『』「」×→←↑↓●○◆◇※℃％−〈〉《》、。')
    for p in glob.glob(ROOT + '/src/**/*.js', recursive=True) + [ROOT + '/index.html', ROOT + '/style.css']:
        if os.path.exists(p):
            s |= set(open(p, encoding='utf-8').read())
    return s

os.makedirs(SRC, exist_ok=True); os.makedirs(ROOT + '/fonts', exist_ok=True)
chars = used(); han = {c for c in chars if 0x3400 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFAFF}
for name, (path, kind) in FONTS.items():
    ttf = os.path.join(SRC, os.path.basename(path))
    if not os.path.exists(ttf): urllib.request.urlretrieve(BASE + path, ttf)
    want = (han | set('0123456789')) if kind == 'han' else {c for c in chars if ord(c) >= 0x20}
    out = f'{ROOT}/fonts/{name}.woff2'
    subprocess.run([sys.executable, '-m', 'fontTools.subset', ttf, '--text=' + ''.join(sorted(want)), '--flavor=woff2', '--layout-features=*', '--output-file=' + out], check=True)
    from fontTools.ttLib import TTFont
    cm = TTFont(out).getBestCmap(); miss = ''.join(sorted(c for c in (han if kind == 'han' else want - han) if ord(c) not in cm and ord(c) > 0x7F))
    print(f'{name:7s} {os.path.getsize(out) / 1024:7.1f} KB  글자 {len(cm)}  없는 글자: {miss or "없음"}')
