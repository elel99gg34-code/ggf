#!/usr/bin/env python3
"""scripts/fonts.json 에 적힌 오픈 라이선스 글꼴을 내려받아 woff2 로 저장하고 목록 파일을 만든다.

사용법:  pip install fonttools brotli && python3 scripts/fetch-fonts.py
"""
import io
import json
import pathlib
import re
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src/renderer/fonts"
OUT.mkdir(parents=True, exist_ok=True)


def ksx1001_hanja():
    chars = []
    for hi in range(0xCA, 0xFE):
        for lo in range(0xA1, 0xFF):
            try:
                chars.append(ord(bytes([hi, lo]).decode("euc-kr")))
            except UnicodeDecodeError:
                pass
    return chars


RANGES = [(0x20, 0x7E), (0xA0, 0x17F), (0x2000, 0x206F), (0x20A0, 0x20BF), (0x2100, 0x214F), (0x2150, 0x218F),
          (0x2190, 0x21FF), (0x2200, 0x22FF), (0x2460, 0x24FF), (0x2500, 0x25FF), (0x2600, 0x26FF), (0x2700, 0x27BF),
          (0x3000, 0x303F), (0x3130, 0x318F), (0x3200, 0x32FF), (0x3300, 0x33FF), (0xAC00, 0xD7A3), (0xFF00, 0xFFEF)]


def get(url):
    # 빈 User-Agent 로 요청하면 구글 폰트가 조각내지 않은 전체 TTF 를 돌려준다.
    req = urllib.request.Request(url, headers={"User-Agent": ""})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:
            if attempt == 3:
                raise


def convert(job):
    font, weight, url = job
    f = TTFont(io.BytesIO(get(url)))
    names = {n: (f["name"].getDebugName(n) or "").strip() for n in (0, 13, 14)}
    if font.get("subset"):
        opts = subset.Options()
        opts.layout_features = ["*"]
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        s = subset.Subsetter(opts)
        s.populate(unicodes=[c for a, b in RANGES for c in range(a, b + 1)] + ksx1001_hanja())
        s.subset(f)
    f.flavor = "woff2"
    name = f"{font['family'].replace(' ', '')}-{weight}.woff2"
    f.save(OUT / name)
    return font["family"], weight, name, names


def main():
    fonts = json.loads((ROOT / "scripts/fonts.json").read_text("utf-8"))
    jobs = []
    for font in fonts:
        q = urllib.parse.quote_plus(font["family"]) + ":" + ",".join(map(str, font["weights"])) + "&subset=korean,latin-ext"
        css = get("https://fonts.googleapis.com/css?family=" + q).decode()
        found = dict(re.findall(r"font-weight: (\d+);\s*src: url\(([^)]+)\)", css))
        for w in font["weights"]:
            jobs.append((font, w, found[str(w)]))
    with ProcessPoolExecutor() as ex:
        done = list(ex.map(convert, jobs))
    files, notices = {}, {}
    for family, weight, name, names in done:
        files.setdefault(family, {})[weight] = name
        notices.setdefault(family, names)
    manifest = [{"family": f["family"], "label": f["label"], "cat": f["cat"], "files": files[f["family"]]} for f in fonts]
    (ROOT / "src/renderer/js/data/fonts.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", "utf-8")
    lines = [f"{fam}\n  {n[0]}\n  {n[13]}\n  {n[14]}\n" for fam, n in notices.items()]
    (ROOT / "src/renderer/fonts/FONT-NOTICES.txt").write_text("\n".join(lines), "utf-8")
    total = sum(p.stat().st_size for p in OUT.glob("*.woff2"))
    print(f"{len(manifest)} families, {len(done)} files, {total / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
