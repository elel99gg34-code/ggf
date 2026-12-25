"""Subset the two UI faces to the characters the game uses.  usage: build_fonts.py <fontsource dir>  (both fonts are OFL)"""
import sys, re, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
src = pathlib.Path(sys.argv[1]); root = pathlib.Path(__file__).resolve().parents[2]; out = root / 'assets/fonts'; out.mkdir(parents=True, exist_ok=True)
text = ''.join(p.read_text('utf8') for p in [*root.glob('js/**/*.js'), *root.glob('*.html'), *root.glob('css/*.css')]); ch = {c for c in text if ord(c) > 126 and c.isprintable()} | {chr(i) for i in range(32, 127)}
import tempfile
def make(parts, name):
    tmp = tempfile.mkdtemp(); fs = []
    for i, p in enumerate(parts):
        f = TTFont(p); o = subset.Options(); o.layout_features = ['*']; o.hinting = False; o.notdef_outline = True; s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in ch if i == 0 or ord(c) not in seen]) if i else s.populate(unicodes=[ord(c) for c in ch]); s.subset(f); f.flavor = None; q = f'{tmp}/{i}.ttf'
        seen = (seen if i else set()) | set(f.getBestCmap()); f.save(q); fs.append(q)
    f = Merger().merge(fs) if len(fs) > 1 else TTFont(fs[0]); f.flavor = 'woff2'; f.save(out / name); miss = [c for c in ch if ord(c) not in f.getBestCmap() and not c.isspace()]; print(name, (out / name).stat().st_size // 1024, 'KB missing:', ''.join(sorted(miss))[:80])
B = src / 'black-han-sans/files'; P = src / 'ibm-plex-sans-kr/files'
make([B / 'black-han-sans-latin-400-normal.woff2', B / 'black-han-sans-korean-400-normal.woff2'], 'bhs.woff2')
for w in (400, 700): make([P / f'ibm-plex-sans-kr-latin-{w}-normal.woff2', P / f'ibm-plex-sans-kr-korean-{w}-normal.woff2'], f'plex{w}.woff2')
