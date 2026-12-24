"""Builds the cast: MakeHuman CC0 body + clothes, fitted, re-coloured, atlased, rigged, plus carved masks.

usage: build_chars.py <makehuman-data package dir> <makehuman targets.npz> <out dir> [names...]
"""
import sys, os, io, json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, binary_dilation, distance_transform_edt
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import masks
from glb import GLB

PKG, TGT, OUT = sys.argv[1:4]
D = PKG + '/public/data/'

# ---------------------------------------------------------------- model loading
_cache = {}


def load_json(p):
    if p not in _cache: _cache[p] = json.load(open(p))
    return _cache[p]


class Src:
    """three.js legacy JSON -> arrays"""
    def __init__(self, path):
        j = load_json(path)
        self.j = j
        self.v = np.array(j['vertices'], float).reshape(-1, 3)
        self.uv = np.array(j['uvs'][0], float).reshape(-1, 2)
        f = j['faces']; i = 0
        q, qu, mt = [], [], []
        while i < len(f):
            t = f[i]; i += 1
            n = 4 if t & 1 else 3
            vi = f[i:i + n]; i += n
            m = 0
            if t & 2: m = f[i]; i += 1
            if t & 4: i += 1
            ui = [0] * n
            if t & 8: ui = f[i:i + n]; i += n
            q.append(vi + [-1] * (4 - n)); qu.append(ui + [-1] * (4 - n)); mt.append(m)
        self.f, self.fu, self.m = np.array(q), np.array(qu), np.array(mt)
        k = j['influencesPerVertex']
        self.si = np.array(j['skinIndices']).reshape(-1, k)
        self.sw = np.array(j['skinWeights'], float).reshape(-1, k)
        self.bones = [b['name'] for b in j['bones']]


# ---------------------------------------------------------------- skeleton
S2 = ('L', 'R')
BONES = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck')]
for s in S2:
    BONES += [('clav' + s, 'chest'), ('uarm' + s, 'clav' + s), ('farm' + s, 'uarm' + s), ('wrist' + s, 'farm' + s), ('hand' + s, 'wrist' + s)]
    for k in range(1, 6):
        for q in range(1, 4):
            BONES.append((f'f{k}{q}{s}', f'f{k}{q-1}{s}' if q > 1 else 'hand' + s))
    BONES += [('thigh' + s, 'hips'), ('shin' + s, 'thigh' + s), ('foot' + s, 'shin' + s), ('toe' + s, 'foot' + s)]
BI = {n: i for i, (n, _) in enumerate(BONES)}


def reduce_name(n):
    n = n.replace('____head', '').replace('____tail', '')
    s = n[-1] if n.endswith(('.L', '.R')) else ''
    b = n[:-2] if s else n
    t = lambda x: x + s
    if b in ('root', 'spine05', 'pelvis'): return 'hips'
    if b in ('spine04', 'spine03'): return 'spine'
    if b in ('spine02', 'spine01', 'breast'): return 'chest'
    if b.startswith('neck'): return 'neck'
    if b in ('clavicle', 'shoulder01'): return t('clav')
    if b.startswith('upperarm'): return t('uarm')
    if b == 'lowerarm01': return t('farm')
    if b == 'lowerarm02': return t('wrist')
    if b == 'wrist' or b.startswith('metacarpal'): return t('hand')
    if b.startswith('finger'):
        a, c = b[6:].split('-'); return f'f{a}{c}{s}'
    if b.startswith('upperleg'): return t('thigh')
    if b.startswith('lowerleg'): return t('shin')
    if b == 'foot': return t('foot')
    if b.startswith('toe'): return t('toe')
    return 'head'


HEADS = dict(hips='spine05____head', spine='spine04____head', chest='spine02____head', neck='neck01____head', head='head____head')
for s in S2:
    e = '.' + s
    HEADS.update({'clav' + s: f'clavicle{e}____head', 'uarm' + s: f'upperarm01{e}____head', 'farm' + s: f'lowerarm01{e}____head',
                  'wrist' + s: f'lowerarm02{e}____head', 'hand' + s: f'wrist{e}____head', 'thigh' + s: f'upperleg01{e}____head',
                  'shin' + s: f'lowerleg01{e}____head', 'foot' + s: f'foot{e}____head', 'toe' + s: f'toe1-1{e}____head'})
    for k in range(1, 6):
        for q in range(1, 4): HEADS[f'f{k}{q}{s}'] = f'finger{k}-{q}{e}____head'


def reduce_weights(src):
    mp = np.array([BI[reduce_name(n)] for n in src.bones])
    W = np.zeros((len(src.si), len(BONES)))
    for k in range(src.si.shape[1]):
        np.add.at(W, (np.arange(len(src.si)), mp[src.si[:, k]]), src.sw[:, k])
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def top4(W):
    i = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, i, 1)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    b = np.round(w * 255).astype(int)
    b[:, 0] += 255 - b.sum(1)
    i = np.where(b > 0, i, 0)
    return i.astype(np.uint8), b.astype(np.uint8)


# ---------------------------------------------------------------- body
_T = None


def target(n, w=1.0):
    global _T
    if _T is None: _T = np.load(TGT)
    i = _T['targets/' + n + '.index']; v = _T['targets/' + n + '.vector']
    return i, v.astype(float) * 1e-3 * w


def morph(base, spec):
    v = base.copy()
    for n, w in spec:
        i, d = target(n, w)
        if len(i): v[i] += d
    return v


def bodyspec(sex='male', race='asian', muscle=0.5, weight=0.5, height=0.5, old=0.0, extra=()):
    out = []
    age = [('young', 1 - old), ('old', old)]
    mus = [('minmuscle', max(0, 1 - 2 * muscle)), ('averagemuscle', 1 - abs(2 * muscle - 1)), ('maxmuscle', max(0, 2 * muscle - 1))]
    wei = [('minweight', max(0, 1 - 2 * weight)), ('averageweight', 1 - abs(2 * weight - 1)), ('maxweight', max(0, 2 * weight - 1))]
    hei = [('minheight', max(0, 1 - 2 * height)), ('maxheight', max(0, 2 * height - 1))]
    for a, aw in age:
        if aw <= 0: continue
        out.append((f'macrodetails/{race}-{sex}-{a}', aw))
        for m, mw in mus:
            for w, ww in wei:
                k = aw * mw * ww
                if k <= 0: continue
                out.append((f'macrodetails/universal-{sex}-{a}-{m}-{w}', k))
                for h, hw in hei:
                    if hw > 0: out.append((f'macrodetails/height/{sex}-{a}-{m}-{w}-{h}', k * hw))
    return out + list(extra)


# ---------------------------------------------------------------- textures
def tex(p, size=None):
    im = Image.open(p).convert('RGBA')
    if size and im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(float) / 255


def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hsv(c):
    mx, mn = c.max(-1), c.min(-1); d = mx - mn + 1e-9
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    return h, d / (mx + 1e-9), mx


def weave(n, period=4, kind='twill'):
    y, x = np.mgrid[0:n, 0:n]
    if kind == 'twill': w = np.sin((x + y) * 2 * np.pi / period) * 0.6 + np.sin((x - y * 0.5) * 2 * np.pi / (period * 1.7)) * 0.25
    elif kind == 'knit': w = np.abs(np.sin(x * np.pi / period)) - 0.5 + 0.4 * np.sin(y * 2 * np.pi / period + np.sin(x * np.pi / period) * 2)
    else: w = np.sin(x * 2 * np.pi / period) * np.sin(y * 2 * np.pi / period)
    return w


def h2n(h, k):
    gy, gx = np.gradient(h)
    n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def blend_n(a, b):
    n = np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def cloth_tiles(name, size, recolor, kind='twill', seed=1, rough=0.86):
    d = f'{D}proxies/clothes/{name}/textures/{name}'
    c = lin(tex(d + '_diffuse.png', size)[..., :3])
    ao = np.ones((size, size))
    if os.path.exists(d + '_ao.png'): ao = tex(d + '_ao.png', size)[..., 0]
    n = np.dstack([np.zeros((size, size, 2)), np.ones((size, size))])
    if os.path.exists(d + '_normal.png'):
        n = tex(d + '_normal.png', size)[..., :3] * 2 - 1
        n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    lum = c @ [0.3, 0.59, 0.11]
    # big soft wrinkles + weave
    wr = masks.noise(size, 7, seed, 3); wr = np.abs(wr - 0.5) * 2
    n = blend_n(n, h2n(gaussian_filter(wr, 2.5), 5.0 * size / 1024))
    wv = weave(size, 4 if size >= 1024 else 3, kind)
    n = blend_n(n, h2n(wv, 0.13))
    r = np.full((size, size), rough); m = np.zeros((size, size))
    c, r, m = recolor(c, r, m, lum)
    g = masks.noise(size, 40, seed + 2, 3)
    big = masks.noise(size, 5, seed + 4, 4)
    c = c * (0.90 + 0.05 * wv[..., None]) * (0.82 + 0.36 * g[..., None]) * (0.86 + 0.28 * big[..., None])
    return c, n, r, m, ao


def hue_range(c, lo, hi, smin=0.12):
    h, s, v = hsv(srgb(c))
    a = ((h >= lo) & (h <= hi)) if lo <= hi else ((h >= lo) | (h <= hi))
    return gaussian_filter((a & (s > smin)).astype(float), 1.0)[..., None]


def tint(c, k, col, gain=1.0, gamma=1.0):
    """replace hue by col, keep luminance detail"""
    l = (c @ [0.3, 0.59, 0.11])[..., None]
    ref = max(1e-4, float((l * k).sum() / max(1e-4, k.sum())))
    n = np.clip(l / ref, 0, 4) ** gamma * gain
    return c * (1 - k) + np.array(col) * n * k


ALL = lambda c: np.ones(c.shape[:2] + (1,))


def rc_jacket(jacket, shirt, pants, pg=0.8):
    def f(c, r, m, lum):
        red = hue_range(c, 0.9, 0.05, 0.30); blue = hue_range(c, 0.50, 0.72, 0.18)
        grn = np.clip(1 - red - blue, 0, 1)
        out = tint(c, grn, jacket)
        out = tint(out, blue, pants, 1, pg)
        out = tint(out, red, shirt, 1, 0.8)
        return out, r, m
    return f


def rc_suit(suit, shirt=None, tie=None, stripe=0.0):
    def f(c, r, m, lum):
        br = np.clip((lum - 0.16) / 0.1, 0, 1)[..., None]
        out = tint(c, 1 - br, suit, 1, 0.85)
        if shirt: out = tint(out, br, shirt, 1, 0.8)
        if tie:
            n = c.shape[0]; y, x = np.mgrid[0:n, 0:n] / n
            k = gaussian_filter(((x > 0.355) & (x < 0.43) & (y > 0.055) & (y < 0.165) & (lum < 0.5)).astype(float), 1)[..., None]
            sat = hsv(srgb(gaussian_filter(c, (3, 3, 0))))[1]; k = k * np.clip(gaussian_filter((sat > 0.10).astype(float), 5) * 4 - 1, 0, 1)[..., None]
            out = out * (1 - k * 0.9) + np.array(tie) * (0.6 + 0.8 * lum[..., None]) * k * 0.9
        if stripe:
            n = c.shape[0]; x = np.arange(n)[None, :, None]
            s = (np.abs((x % 22) - 11) < 0.7) * stripe * (1 - br)
            out = out + s
        return out, r - 0.12, m
    return f


def rc_overall(over, tee, dirt=0.5):
    def f(c, r, m, lum):
        blue = hue_range(c, 0.5, 0.75, 0.18)
        out = tint(c, blue, over, 1, 0.9)
        wh = np.clip(1 - blue[..., 0], 0, 1) * np.clip((lum - 0.35) / 0.2, 0, 1)
        out = tint(out, wh[..., None], tee)
        n = c.shape[0]
        d = np.clip((masks.noise(n, 6, 77, 5) - 0.52) * 5, 0, 1)[..., None] * dirt
        return out * (1 - d) + np.array([0.035, 0.028, 0.022]) * d, r, m
    return f


def rc_two(top, bottom, stain=None, pg=0.9, thr=None, stripe=None):
    """tee + jeans sheets: jeans are blue, everything else is the top (logos flattened)"""
    def f(c, r, m, lum):
        n = c.shape[0]; y, x = np.mgrid[0:n, 0:n] / n
        jeans = ((y > 0.43)).astype(float)
        if thr: jeans = thr(x, y).astype(float)
        jeans = gaussian_filter(jeans, 1)[..., None]
        flat = np.array(top) * np.ones_like(c)
        soft = gaussian_filter(lum, 12); soft = soft / soft.mean()
        t = flat * np.clip(soft, 0.75, 1.2)[..., None]
        b = tint(c, np.ones_like(jeans), bottom, 1, pg)
        out = t * (1 - jeans) + b * jeans
        if stripe:
            k = hue_range(c, 0.02, 0.14, 0.6) * (1 - jeans) * ((x > 0.72) | (y < 0.13) | (y > 0.36))[..., None]
            out = out * (1 - k) + np.array(stripe) * k
        if stain:
            d = np.clip((masks.noise(n, 7, 41, 5) - 0.56) * 6, 0, 1)[..., None] * (1 - jeans)
            out = out * (1 - d * 0.85) + np.array(stain) * d * 0.85
        return out, r, m
    return f


def rc_shoe(col, gain=1.0, gamma=0.7):
    def f(c, r, m, lum):
        return tint(c, ALL(c), col, gain, gamma), r - 0.42, m
    return f


# ---------------------------------------------------------------- mesh assembly
class Part:
    def __init__(self, v, f, uv, fu, W):
        self.v, self.f, self.uv, self.fu, self.W = v, f, uv, fu, W

    def tri(self):
        """expand to unique (v,uv) with smooth normals"""
        t, tu = [], []
        q = self.f[:, 3] >= 0
        t = np.vstack([self.f[:, [0, 1, 2]], self.f[q][:, [0, 2, 3]]])
        tu = np.vstack([self.fu[:, [0, 1, 2]], self.fu[q][:, [0, 2, 3]]])
        a, b, c = self.v[t[:, 0]], self.v[t[:, 1]], self.v[t[:, 2]]
        fn = np.cross(b - a, c - a)
        N = np.zeros_like(self.v)
        for k in range(3): np.add.at(N, t[:, k], fn)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        key = t.astype(np.int64) * 1000003 + tu
        u, inv = np.unique(key.ravel(), return_inverse=True)
        vi, ui = u // 1000003, u % 1000003
        return self.v[vi], N[vi], self.uv[ui], self.W[vi], inv.reshape(-1, 3)


def fit(src, body, off=1.0, scale=None):
    j = src.j
    r = np.array(j['ref_vIdxs']); w = np.array(j['weights']); o = np.array(j['offsets'])
    return (body[r] * w[..., None]).sum(1) + o * off


ATW, ATH = 2048, 1024
SLOT = dict(cloth=(0, 0, 1024), skin=(1024, 0, 512), mask=(1536, 0, 512), shoe=(1024, 512, 512), extra=(1536, 512, 512))


class Atlas:
    def __init__(self):
        self.c = np.zeros((ATH, ATW, 3)) + 0.02; self.n = np.zeros((ATH, ATW, 3)); self.n[..., 2] = 1
        self.r = np.full((ATH, ATW), 0.8); self.m = np.zeros((ATH, ATW)); self.ao = np.ones((ATH, ATW))

    def put(self, slot, c, n=None, r=None, m=None, ao=None):
        x, y, s = SLOT[slot]
        sl = (slice(y, y + s), slice(x, x + s))
        self.c[sl] = c
        if n is not None: self.n[sl] = n
        if r is not None: self.r[sl] = r
        if m is not None: self.m[sl] = m
        if ao is not None: self.ao[sl] = ao

    def uv(self, slot, uv):
        x, y, s = SLOT[slot]
        u = np.clip(uv[:, 0], 0.001, 0.999); v = np.clip(1 - uv[:, 1], 0.001, 0.999)
        return np.stack([(x + u * s) / ATW, (y + v * s) / ATH], 1)

    def images(self, q=(86, 84, 84)):
        out = []
        alb = srgb(self.c * (0.55 + 0.45 * self.ao[..., None]))
        nm = self.n * 0.5 + 0.5
        orm = np.stack([self.ao, np.clip(self.r, 0.05, 1), self.m], -1)
        for a, qq in zip((alb, nm, orm), q):
            b = io.BytesIO(); im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
            if a is orm: im = im.resize((ATW // 2, ATH // 2), Image.LANCZOS)
            im.save(b, 'WEBP', quality=qq, method=6); out.append(b.getvalue())
        return out


def lathe(profile, n=40, slot_uv=(0.02, 0.02, 0.4, 0.4)):
    """profile: list of (r,y) -> v, f(quads), uv, fu"""
    p = np.array(profile); m = len(p)
    a = np.linspace(0, 2 * np.pi, n + 1)
    v = []; uv = []
    for i in range(m):
        for k in range(n + 1):
            v.append((p[i, 0] * np.sin(a[k]), p[i, 1], p[i, 0] * np.cos(a[k])))
            uv.append((slot_uv[0] + slot_uv[2] * k / n, slot_uv[1] + slot_uv[3] * i / (m - 1)))
    f = []
    for i in range(m - 1):
        for k in range(n):
            q = i * (n + 1) + k
            f.append((q, q + 1, q + n + 2, q + n + 1))
    f = np.array(f)
    return np.array(v), f, np.array(uv), f.copy()


def sphere(c, r, n=7):
    pr = [(max(1e-4, r * np.sin(t)), -r * np.cos(t)) for t in np.linspace(0, np.pi, 5)]
    v, f, uv, fu = lathe(pr, n, (0.75, 0.05, 0.1, 0.1))
    return v + np.array(c), f, uv, fu


def merge(items):
    V, F, U, FU = [], [], [], []; o = ou = 0
    for v, f, uv, fu in items:
        V.append(v); F.append(np.where(f >= 0, f + o, -1)); U.append(uv); FU.append(np.where(fu >= 0, fu + ou, -1))
        o += len(v); ou += len(uv)
    return np.vstack(V), np.vstack(F), np.vstack(U), np.vstack(FU)


# ---------------------------------------------------------------- cast sheet
BLK = (0.018, 0.018, 0.020)
CAST = {
    'mumyeong': dict(h=1.78, body=bodyspec(muscle=0.62, weight=0.48, height=0.56), cloth='male_casualsuit05', shoe='shoes02',
                     rc=rc_jacket((0.030, 0.034, 0.034), (0.10, 0.10, 0.11), (0.040, 0.043, 0.055)), sc=rc_shoe((0.035, 0.033, 0.032)), hair='short01', hc=(0.02, 0.018, 0.018)),
    'choraengi': dict(h=1.68, body=bodyspec(muscle=0.40, weight=0.30, height=0.36), cloth='male_casualsuit02', shoe='shoes05', kind='knit',
                      rc=rc_two((0.42, 0.13, 0.020), (0.030, 0.031, 0.036), thr=lambda x, y: (y > 0.405) & (x < 0.775 - 0.06 * np.clip((y - 0.55) / 0.1, 0, 1)), stripe=(0.70, 0.66, 0.58)), sc=rc_shoe((0.55, 0.53, 0.50)), hair='short02', hc=(0.16, 0.06, 0.02)),
    'halmi': dict(h=1.62, body=bodyspec('female', muscle=0.45, weight=0.62, height=0.32, old=0.6), cloth='male_casualsuit05', shoe='shoes01',
                  rc=rc_jacket((0.085, 0.030, 0.050), (0.30, 0.24, 0.15), (0.055, 0.050, 0.045)), sc=rc_shoe((0.05, 0.035, 0.028)), hair='bob02', hc=(0.42, 0.41, 0.40)),
    'malttugi': dict(h=1.82, body=bodyspec(muscle=0.72, weight=0.56, height=0.60), cloth='male_worksuit01', shoe='shoes01',
                     rc=rc_overall((0.055, 0.075, 0.095), (0.36, 0.32, 0.26)), sc=rc_shoe((0.07, 0.045, 0.028)), hair='short04', hc=(0.02, 0.017, 0.016)),
    'gaksi': dict(h=1.7, body=bodyspec('female', muscle=0.50, weight=0.40, height=0.58), cloth='male_elegantsuit01', shoe='shoes03',
                  rc=rc_suit((0.23, 0.012, 0.022), (0.72, 0.70, 0.66), (0.02, 0.02, 0.022)), sc=rc_shoe((0.02, 0.02, 0.02)), hair='ponytail01', hc=(0.018, 0.015, 0.016)),
    'baekjeong': dict(h=1.9, body=bodyspec(muscle=0.95, weight=0.74, height=0.74), cloth='male_casualsuit06', shoe='shoes01',
                      rc=rc_two((0.50, 0.47, 0.42), (0.035, 0.036, 0.040), stain=(0.16, 0.012, 0.010)), sc=rc_shoe((0.03, 0.026, 0.024)), hair='short04', hc=(0.02, 0.018, 0.017)),
    'seonbi': dict(h=1.8, body=bodyspec(muscle=0.45, weight=0.36, height=0.66), cloth='male_elegantsuit01', shoe='shoes03',
                   rc=rc_suit((0.016, 0.019, 0.026), (0.74, 0.74, 0.72), (0.016, 0.016, 0.018)), sc=rc_shoe((0.016, 0.016, 0.018)), hair='short01', hc=(0.016, 0.014, 0.014), hat='gat'),
    'yangban': dict(h=1.72, body=bodyspec(muscle=0.40, weight=0.78, height=0.52, old=0.25), cloth='male_elegantsuit01', shoe='shoes01',
                    rc=rc_suit((0.56, 0.47, 0.34), (0.045, 0.05, 0.06), (0.36, 0.03, 0.03)), sc=rc_shoe((0.26, 0.11, 0.04)), hair='short03', hc=(0.09, 0.085, 0.08), hat='fedora', hatc=(0.44, 0.36, 0.26), mask_h=0.112),
    'bangsangsi': dict(h=1.94, body=bodyspec(muscle=0.85, weight=0.50, height=0.92), cloth='male_elegantsuit01', shoe='shoes03',
                       rc=rc_suit((0.012, 0.011, 0.012), (0.20, 0.010, 0.010), (0.62, 0.38, 0.09), stripe=0.012), sc=rc_shoe((0.014, 0.013, 0.013)), hair='short04', hc=(0.016, 0.014, 0.014), mask_h=0.132),
}


def build(name):
    spec = CAST[name]
    base = Src(D + 'models/human_full_size.json')
    body = morph(base.v, spec['body'])
    J = load_json(PKG + '/src/json/rigs/default.json')['joints']
    joint = {b: body[J[HEADS[b]]].mean(0) for b, _ in BONES}
    tips = {f'f{k}3{s}': body[J[f'finger{k}-3.{s}____tail']].mean(0) for k in range(1, 6) for s in S2}
    WB = reduce_weights(base)
    at = Atlas(); parts = []

    # ---- clothes
    cs = Src(f"{D}proxies/clothes/{spec['cloth']}/{spec['cloth']}.json")
    cv = fit(cs, body)
    WC = reduce_weights(cs)
    c, n, r, m, ao = cloth_tiles(spec['cloth'], 1024, spec['rc'], spec.get('kind', 'twill'), seed=sum(map(ord, name)) % 97)
    at.put('cloth', c, n, r, m, ao)
    keep = np.ones(len(cs.f), bool)
    parts.append((Part(cv, cs.f[keep], cs.uv, cs.fu[keep], WC), 'cloth'))
    # ---- shoes
    ss = Src(f"{D}proxies/clothes/{spec['shoe']}/{spec['shoe']}.json")
    c, n, r, m, ao = cloth_tiles(spec['shoe'], 512, spec['sc'], 'plain', 5)
    at.put('shoe', c, n, r, m, ao)
    sv = fit(ss, body)
    parts.append((Part(sv, ss.f, ss.uv, ss.fu, reduce_weights(ss)), 'shoe'))
    # ---- skin: head, neck, hands (and arms under short sleeves)
    bodyf = base.m == 0
    grp = np.zeros(len(BONES), int)
    for b, i in BI.items():
        if b in ('head', 'neck'): grp[i] = 1
        if b.startswith(('hand', 'f1', 'f2', 'f3', 'f4', 'f5')): grp[i] = 2
        if b.startswith('wrist'): grp[i] = 3
        if b.startswith(('farm', 'uarm')): grp[i] = 4
    wg = np.stack([WB[:, grp == k].sum(1) for k in range(5)], 1)
    fv = base.f[:, :4]
    fg = wg[fv].mean(1)
    short = spec['cloth'] in ('male_worksuit01', 'male_casualsuit06')
    chestish = WB[:, BI['chest']]
    neckline = (chestish[fv].mean(1) < 0.985) & (body[fv].mean(1)[:, 1] > joint['neck'][1] - 0.55) & (np.abs(body[fv].mean(1)[:, 0]) < 1.0)
    hands = (fg[:, 2] + fg[:, 3] > 0.35)
    k = (fg[:, 1] > 0.02) | neckline | hands
    if short: k |= fg[:, 4] + fg[:, 3] > 0.3
    k &= bodyf
    skin = lin(tex(f"{D}skins/young_asian_male/textures/young_lightskinned_male_diffuse3.png", 512)[..., :3]) * np.array([0.80, 0.74, 0.70])
    rgh = np.full((512, 512), 0.55)
    # gloves painted where the hand faces live in uv
    glove = np.zeros((512, 512), bool)
    from PIL import ImageDraw
    im = Image.new('L', (512, 512)); dr = ImageDraw.Draw(im)
    for fi in np.where(hands & bodyf)[0]:
        if fg[fi, 2] < 0.55: continue
        u = base.uv[base.fu[fi]]
        dr.polygon([(a * 512, (1 - b) * 512) for a, b in u], fill=255)
    gl = gaussian_filter(binary_dilation(np.asarray(im) > 0, iterations=2).astype(float), 0.6)[..., None]
    lum = (skin @ [0.3, 0.59, 0.11])[..., None]
    leather = np.array([0.030, 0.027, 0.025]) * np.clip(lum / 0.3, 0.4, 1.6)
    nn = h2n(masks.noise(512, 90, 3, 2), 1.6)
    skin = skin * (1 - gl) + leather * gl
    at.put('skin', skin, blend_n(np.dstack([np.zeros((512, 512, 2)), np.ones((512, 512))]), nn * [0.5, 0.5, 1]), rgh * (1 - gl[..., 0]) + 0.48 * gl[..., 0], None, None)
    sbody = body.copy()
    # inflate the hands a hair for glove thickness
    p0 = Part(body, base.f[bodyf], base.uv, base.fu[bodyf], WB)
    t = np.vstack([p0.f[:, [0, 1, 2]], p0.f[:, [0, 2, 3]]])
    fn = np.cross(body[t[:, 1]] - body[t[:, 0]], body[t[:, 2]] - body[t[:, 0]]); BN = np.zeros_like(body)
    for q in range(3): np.add.at(BN, t[:, q], fn)
    BN /= np.linalg.norm(BN, axis=1, keepdims=True) + 1e-12
    sbody += BN * (0.018 * np.clip(wg[:, 2], 0, 1))[:, None]
    parts.append((Part(sbody, base.f[k], base.uv, base.fu[k], WB), 'skin'))
    # ---- mask
    hh = spec.get('mask_h', 0.122)
    g, t = masks.build(name, half_h=hh)
    at.put('mask', t['albedo'], t['normal'], t['rough'], t['metal'], t['ao'])
    hv = body[WB[:, BI['head']] > 0.9]
    face_y = joint['head'][1]
    top = hv[:, 1].max(); chinv = hv[(hv[:, 2] > joint['head'][2] + 0.6)][:, 1].min()
    cy = (chinv + (top - chinv) * 0.47)
    front = hv[np.abs(hv[:, 1] - cy) < 0.7][:, 2].max()
    H1 = np.zeros(len(BONES)); H1[BI['head']] = 1
    mp = g['pos'] * 10 + np.array([0, cy, front - 0.30 - 0.0])
    # wrap: pull sides back around the face
    x = mp[:, 0]; mp[:, 2] -= 0.36 * (np.abs(x) / 0.9) ** 2.4
    mt = g['idx'].reshape(-1, 3)
    # strap
    ang = np.linspace(0.30 * np.pi, 1.70 * np.pi, 41)
    sy = cy + 0.42; band = hv[np.abs(hv[:, 1] - sy) < 0.12]
    hw = np.percentile(np.abs(band[:, 0]), 96) + 0.07; hz = band[:, 2]; cz = (hz.max() + hz.min()) / 2; hd = (hz.max() - hz.min()) / 2 + 0.09
    v = [(np.sin(a) * hw, sy + dy, cz + np.cos(a) * hd) for dy in (-0.09, 0.09) for a in ang]
    f = np.array([(q, q + 1, q + 42, q + 41) for q in range(40)])
    uvs = np.tile([[0.8, 0.8]], (len(v), 1)) + np.array([[0.1 * (i % 41) / 41, 0.05 * (i // 41)] for i in range(len(v))])
    ext = [(np.array(v), f, uvs, f.copy())]
    # ---- hats
    ex_c = np.zeros((512, 512, 3)) + 0.012; ex_r = np.full((512, 512), 0.5); ex_n = h2n(weave(512, 4, 'plain'), 0.35)
    hatparts = []
    if spec.get('hat') == 'gat':
        by = top - 0.30
        prof = [(1e-3, by + 1.26), (0.66, by + 1.26), (0.70, by + 1.22), (0.80, by + 0.10), (0.86, by + 0.02), (1.25, by + 0.05), (1.62, by + 0.02), (1.86, by - 0.07), (1.87, by - 0.10), (1.60, by - 0.01), (0.86, by - 0.02), (0.76, by - 0.02)]
        v, f, uv, fu = lathe(prof, 56, (0.02, 0.02, 0.7, 0.7))
        v[:, 2] += cz + 0.02
        # tilt a touch forward
        a = 0.06; yy = v[:, 1] - by; zz = v[:, 2] - cz; v[:, 1] = by + yy * np.cos(a) - zz * np.sin(a); v[:, 2] = cz + yy * np.sin(a) + zz * np.cos(a)
        ext.append((v, f, uv, fu))
        # bead string
        for q in range(-15, 16):
            tq = q / 15
            px = 0.86 * np.sin(tq * 1.5); pz = cz + 0.35 + 0.95 * np.cos(tq * 1.5) * (1 - 0.0 * abs(tq))
            py = by - 0.05 - 3.3 * (1 - abs(tq) ** 2.4) ** 0.9
            ext.append(sphere((px, py, pz), 0.055 if q % 5 else 0.085))
        yy, xx = np.mgrid[0:512, 0:512]
        ex_c[:] = np.array([0.010, 0.0095, 0.010]) * (1 + 0.6 * ((xx % 6 < 2) ^ (yy % 6 < 2)))[..., None]
        ex_c[(yy > 512 * 0.80) & (xx > 512 * 0.72) & (yy < 512 * 0.99)] = (0.42, 0.20, 0.05)
        ex_r[:] = 0.42; ex_r[(yy > 512 * 0.80) & (xx > 512 * 0.72)] = 0.18
    if spec.get('hat') == 'fedora':
        fs = Src(f"{D}proxies/clothes/fedora/fedora.json")
        ft = lin(tex(f"{D}proxies/clothes/fedora/textures/fedora_texture_grey.png", 512)[..., :3])
        k0 = np.clip((ft @ [0.3, 0.59, 0.11]) / 0.05, 0, 1)[..., None]
        ex_c = tint(ft, ALL(ft), spec['hatc'], 1, 0.8)
        # hat band
        fn_ = tex(f"{D}proxies/clothes/fedora/textures/fedora_normal.png", 512)[..., :3] * 2 - 1
        ex_n = blend_n(fn_ / np.linalg.norm(fn_, axis=-1, keepdims=True), h2n(masks.noise(512, 100, 8, 2), 0.8)); ex_r[:] = 0.92
        fv_ = fit(fs, body); fc = fv_.mean(0); fv_ = (fv_ - fc) * np.array([1.17, 1.12, 1.17]) + fc; fv_[:, 1] += 0.34; fv_[:, 2] += 0.06
        hatparts.append((Part(fv_, fs.f, fs.uv, fs.fu, np.tile(H1, (len(fv_), 1))), 'extra'))
        ex_c[int(512 * 0.10):int(512 * 0.2), int(512 * 0.76):int(512 * 0.99)] = 0.012
    at.put('extra', ex_c, ex_n, ex_r)
    ev, ef, euv, efu = merge(ext)
    if spec.get('hat') == 'fedora': euv[:] = (0.86, 0.86)
    parts.append((Part(ev, ef, euv, efu, np.tile(H1, (len(ev), 1))), 'extra'))
    parts += hatparts

    # ---- hair (alpha)
    hairs = None
    if spec.get('hair'):
        hs = Src(f"{D}proxies/hair/{spec['hair']}/{spec['hair']}.json")
        hvv = fit(hs, body)
        if spec.get('hat') == 'gat':
            pass
        ht = tex([f"{D}proxies/hair/{spec['hair']}/textures/" + x for x in os.listdir(f"{D}proxies/hair/{spec['hair']}/textures") if 'diffuse' in x][0], 512)
        l = lin(ht[..., :3]) @ [0.3, 0.59, 0.11]
        ref = l[ht[..., 3] > 0.5].mean()
        hc = np.array(spec['hc']) * np.clip(l / ref, 0.15, 3.5)[..., None] ** 0.8
        a = ht[..., 3]
        # bleed colour outwards so mips do not go dark
        idx = distance_transform_edt(a < 0.4, return_distances=False, return_indices=True)
        hc = hc[idx[0], idx[1]]
        hairs = (Part(hvv, hs.f, hs.uv, hs.fu, reduce_weights(hs)), np.dstack([srgb(hc), a]))

    # ---- to metres, feet on floor
    lo = sv[:, 1].min()
    sc = spec['h'] / (hv[:, 1].max() - lo)
    M = lambda p: (p - np.array([0, lo, 0])) * sc
    G = GLB()
    P, Nn, U, W, I = [], [], [], [], []; o = 0
    for prt, slot in parts:
        p, nr, uv, w, tr = prt.tri()
        P.append(M(p)); Nn.append(nr); U.append(at.uv(slot, uv)); W.append(w); I.append(tr + o); o += len(p)
    # mask verts come with their own normals
    p = M(mp); P.append(p); Nn.append(g['nrm']); x0, y0, sz = SLOT['mask']
    U.append(np.stack([(x0 + g['uv'][:, 0] * sz) / ATW, (y0 + g['uv'][:, 1] * sz) / ATH], 1)); W.append(np.tile(H1, (len(p), 1))); I.append(mt + o)
    P, Nn, U, W, I = map(np.vstack, (P, Nn, U, W, I))

    ids = {}
    order = [b for b, _ in BONES]
    jp = {b: M(joint[b]) for b in order}
    for b, par in BONES:
        t = jp[b] - (jp[par] if par else 0)
        ids[b] = G.node(name=b, translation=[float(x) for x in t])
        if par: G.j['nodes'][ids[par]].setdefault('children', []).append(ids[b])
    ibm = np.zeros((len(order), 16), np.float32)
    for i, b in enumerate(order):
        m4 = np.eye(4); m4[:3, 3] = -jp[b]; ibm[i] = m4.T.reshape(-1)
    G.j['skins'] = [dict(joints=[ids[b] for b in order], skeleton=ids['hips'], inverseBindMatrices=G.acc(ibm, 'MAT4', None))]

    def prim(P, Nn, U, W, I, mat):
        ji, jw = top4(W)
        nq = np.zeros((len(Nn), 4), np.int8); nq[:, :3] = np.round(Nn * 127)
        return dict(attributes=dict(POSITION=G.acc(P.astype(np.float32), 'VEC3', mm=True), NORMAL=G.acc(nq[:, :3].astype(np.float32) / 127, 'VEC3'),
                                    TEXCOORD_0=G.acc(np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16), 'VEC2', norm=True),
                                    JOINTS_0=G.acc(ji, 'VEC4'), WEIGHTS_0=G.acc(jw, 'VEC4', norm=True)),
                    indices=G.acc(I.astype(np.uint16 if len(P) < 65536 else np.uint32).ravel(), 'SCALAR', 34963), material=mat)
    ims = at.images()
    a, nm, orm = [G.image(x, 'image/webp') for x in ims]
    mat = G.material(name='body', pbrMetallicRoughness=dict(baseColorTexture=dict(index=a), metallicRoughnessTexture=dict(index=orm)), normalTexture=dict(index=nm))
    prims = [prim(P, Nn, U, W, I, mat)]
    if hairs:
        prt, img = hairs
        p, nr, uv, w, tr = prt.tri(); uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
        uv = uv - np.floor(uv.min(0)) if uv.min() < -0.01 else uv
        b = io.BytesIO(); Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA').save(b, 'WEBP', quality=82, method=6)
        h = G.image(b.getvalue(), 'image/webp')
        hm = G.material(name='hair', alphaMode='MASK', alphaCutoff=0.42, doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=h), roughnessFactor=0.55, metallicFactor=0))
        prims.append(prim(M(p), nr, np.clip(uv, 0, 1), w, tr, hm))
    G.j['skins'][0]['name'] = name
    mn = G.node(name='skin', mesh=G.mesh(prims, name), skin=0)
    root = G.node(name=name, children=[ids['hips'], mn], extras=dict(height=float(M(hv)[:, 1].max()), tips={k: [float(x) for x in M(v)] for k, v in tips.items()}))
    G.j['scenes'][0]['nodes'] = [root]
    path = f'{OUT}/{name}.glb'
    G.save(path)
    msg = f'{name}: verts {len(P)} tris {len(I)} height {M(hv)[:,1].max():.2f}m size {os.path.getsize(path)//1024}KB'

    # ---- first-person arms from the player's own sleeves and gloves
    if name == 'mumyeong':
        A = GLB(); arm = {'uarmL', 'farmL', 'wristL', 'handL', 'uarmR', 'farmR', 'wristR', 'handR'} | {b for b in BI if b[0] == 'f' and b[1].isdigit()}
        ai = np.array([b in arm for b in order]); ws = W[:, ai].sum(1)
        ks = ws[I].mean(1) > 0.80
        I2 = I[ks]; u, inv = np.unique(I2.ravel(), return_inverse=True)
        G = A
        ids2 = {}
        for b, par in BONES:
            t = jp[b] - (jp[par] if par else 0); ids2[b] = A.node(name=b, translation=[float(x) for x in t])
            if par: A.j['nodes'][ids2[par]].setdefault('children', []).append(ids2[b])
        A.j['skins'] = [dict(joints=[ids2[b] for b in order], skeleton=ids2['hips'], inverseBindMatrices=A.acc(ibm, 'MAT4', None))]
        a, nm, orm = [A.image(x, 'image/webp') for x in ims]
        mat = A.material(name='body', doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=a), metallicRoughnessTexture=dict(index=orm)), normalTexture=dict(index=nm))
        mn = A.node(name='skin', mesh=A.mesh([prim(P[u], Nn[u], U[u], W[u], inv.reshape(-1, 3), mat)], 'arms'), skin=0)
        A.j['scenes'][0]['nodes'] = [A.node(name='arms', children=[ids2['hips'], mn], extras=dict(tips={k: [float(x) for x in M(v)] for k, v in tips.items()}))]
        A.save(f'{OUT}/arms.glb'); msg += f' | arms tris {len(I2)} {os.path.getsize(OUT+"/arms.glb")//1024}KB'
    return msg


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[4:] or list(CAST)
    with Pool(min(4, len(names))) as p:
        for r in p.imap_unordered(build, names): print(r, flush=True)
