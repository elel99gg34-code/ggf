"""Procedural tiling PBR textures. usage: build_tex.py <outdir> [names]
<name>_c.webp = sRGB albedo, <name>_n.webp = normal.xy + roughness.  Also writes avg.json (linear mean albedo, for the baker)."""
import math, sys, os, json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
from multiprocessing import Pool
OUT = sys.argv[1]; N = 1024
yy, xx = np.mgrid[0:N, 0:N] / N


def ss(a, b, x): t = np.clip((x - a) / (b - a + 1e-12), 0, 1); return t * t * (3 - 2 * t)


def noise(f, seed, oct=5, gain=0.5, fy=None, ridged=False):
    r = np.random.default_rng(seed); out = 0; amp = 1; tot = 0; fy = fy or f
    for o in range(oct):
        a, b = int(fy * 2 ** o), int(f * 2 ** o)
        if max(a, b) > N // 2: break
        g = r.random((a, b)); v = map_coordinates(g, [yy * a, xx * b], order=3 if o < 3 else 1, mode='grid-wrap')
        if ridged: v = 1 - np.abs(2 * v - 1)
        out = out + amp * v; tot += amp; amp *= gain
    return out / tot


def blur(a, s): return gaussian_filter(a, s, mode='wrap')
def mix(a, b, k): k = k[..., None] if np.ndim(k) == 2 else k; return a * (1 - k) + np.asarray(b) * k
def col(c): return np.ones((N, N, 3)) * np.asarray(c, float)


def cells(nx, ny, off=0.0, seed=0):
    """brick/tile grid -> (cell random, distance-to-edge in tile units u,v, ids)"""
    r = np.random.default_rng(seed); v = yy * ny; j = np.floor(v).astype(int); u = xx * nx + off * (j % 2); i = np.floor(u).astype(int) % nx
    fu, fv = u - np.floor(u), v - np.floor(v); R = r.random((ny, nx, 6)); return R[j % ny, i], np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv), fu, fv


def cracks(seed, n=26, w=0.0016):
    r = np.random.default_rng(seed); p = r.random((n, 2)); d1 = np.full((N, N), 9.); d2 = d1.copy(); wx = (noise(6, seed + 1) - .5) * .12; wy = (noise(6, seed + 2) - .5) * .12
    for a, b in p:
        dx = (xx + wx - a + .5) % 1 - .5; dy = (yy + wy - b + .5) % 1 - .5; d = np.hypot(dx, dy); d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    return ss(w * 2.4, w * .5, d2 - d1)


def drips(seed, n=22, L=.5):
    r = np.random.default_rng(seed); o = np.zeros((N, N)); wob = (noise(5, seed) - .5) * .012
    for _ in range(n):
        a, b, w, l = r.random(), r.random(), .002 + .008 * r.random() ** 2, L * (.2 + .8 * r.random()); dx = np.abs((xx + wob - a + .5) % 1 - .5); dy = (yy - b) % 1; o = np.maximum(o, np.exp(-(dx / w) ** 2) * ss(l, 0, dy) * ss(0, .01, dy) * (.4 + .6 * r.random()))
    return o


def tiles(nx, ny, base, var, grout, gw, rough=.12, off=0, seed=1, bevel=.06, stain=.5, crackp=.04, relief=5.0, hv=None):
    R, eu, ev, fu, fv = cells(nx, ny, off, seed); asp = ny / nx
    e = np.minimum(eu * asp if asp < 1 else eu, ev if asp < 1 else ev / asp); g = ss(gw * .8, gw * 1.3, e); h = ss(gw * .8, gw + bevel, e)
    tilt = ((R[..., 1] - .5) * (fu - .5) + (R[..., 2] - .5) * (fv - .5)) * .25
    c = np.asarray(base) * (1 + var * (R[..., 0:1] - .5) * 2)
    if hv is not None: c = hv(c, R)
    glz = noise(9, seed + 3); c = c * (.93 + .14 * glz[..., None])
    broken = (R[..., 3] < crackp); ck = cracks(seed + 5, 60, .0014) * broken; chip = ss(.62, .66, noise(30, seed + 8)) * (R[..., 4] < .10) * ss(.22, .02, e)
    gc = np.asarray(grout) * (.7 + .6 * noise(24, seed + 4)[..., None]); c = mix(gc, c, g); c = mix(c, np.asarray(grout) * .45, np.maximum(ck * .8, chip * .9))
    grime = ss(.5, .85, noise(4, seed + 6)) * stain; edge = ss(.16, 0, e) * grime
    c = mix(c, np.array([.10, .075, .045]), np.clip(edge * .55 + grime * .16 + drips(seed + 7) * stain * .30, 0, .8))
    r = rough + .10 * glz + (1 - g) * .6 + chip * .5 + grime * .22 + ck * .3
    H = (h * (1 + tilt) - ck * .4 - chip * .5) * relief + noise(12, seed + 11, 2) * .55
    return c, H, r


def wood(n, base, seed, gap=.006, dark=.5):
    r = np.random.default_rng(seed); j = np.floor(yy * n).astype(int); R = r.random((n, 4))[j]; fv = yy * n - j; e = np.minimum(fv, 1 - fv)
    warp = noise(3, seed, 3, fy=8) * 1.0; g = np.sin((yy * n * 9 + warp * 5 + R[..., 1] * 20) * 2 * np.pi * .5 + np.sin(xx * 2 * np.pi + R[..., 0] * 6) * 1.4) * .5 + .5
    fib = noise(4, seed + 1, 3, fy=256); c = np.asarray(base) * (.70 + .28 * g[..., None] * dark + .35 * fib[..., None]) * (.8 + .4 * R[..., 2:3])
    k = ss(gap * n * .5, gap * n * 1.6, e); c = c * (.15 + .85 * k[..., None]); return c, k * 5 + g * .35 + fib * .9, .52 + .2 * fib + .3 * (1 - k)


def corr(period, duty=.32, slope=.14, axis='x'):
    t = ((xx if axis == 'x' else yy) * period) % 1; return ss(duty / 2, duty / 2 + slope, np.abs(t - .5))


def rusty(c, h, r, seed, amt=.55, sc=6, base=None):
    """corrosion: broken-up cores, pin-prick specks, a stained halo and runs below"""
    n = noise(sc * 2, seed, 6, .62); m = noise(2, seed + 7, 4); k = ss(amt + .10, amt + .17, n + (m - .5) * .55); k = np.maximum(k, ss(.80, .86, noise(46, seed + 5, 3) + (m - .5) * .35) * .9); f = noise(48, seed + 2, 4)
    run = sum(np.roll(k, i * 7, 0) * math.exp(-i / 7) for i in range(1, 24)) / 7; halo = np.clip(blur(k, 9) * 1.6 + run * .75 * (.5 + .8 * noise(3, seed + 9, 4, fy=2)), 0, 1)
    rc = np.stack([.15 + .15 * f, .062 + .06 * f, .025 + .025 * f], -1); c = mix(c, c * np.array([.62, .42, .28]), halo * .75)
    return mix(c, rc, k * .92), h - k * .5 + k * f * 1.2, r * (1 - k) + (.78 + .2 * f) * k + halo * (1 - k) * .10, k


def T(name):
    s = sum(map(ord, name)) % 1000
    if name == 'tile_mint': return tiles(14, 14, (.31, .55, .47), .10, (.38, .37, .33), .035, .10, seed=s, relief=6)
    if name == 'tile_white': return tiles(8, 8, (.70, .71, .67), .035, (.33, .32, .29), .022, .09, seed=s, relief=7, crackp=.07)
    if name == 'tile_blue':
        def hv(c, R): k = R[..., 5:6]; return np.where(k < .45, np.array([.055, .27, .33]), np.where(k < .8, np.array([.10, .38, .42]), np.array([.32, .55, .52]))) * (.85 + .3 * R[..., 0:1])
        return tiles(28, 28, (1, 1, 1), 0, (.42, .44, .40), .06, .10, seed=s, relief=4, crackp=0, stain=.35, hv=hv)
    if name == 'tile_floor':
        def hv(c, R): k = R[..., 5:6]; return np.where(k < .16, np.array([.16, .33, .28]), np.where(k < .22, np.array([.33, .13, .08]), np.array([.56, .54, .48]))) * (.88 + .24 * R[..., 0:1])
        return tiles(32, 32, (1, 1, 1), 0, (.20, .19, .165), .07, .26, seed=s, relief=3.2, crackp=0, stain=.7, off=.5, hv=hv)
    if name == 'facade':  # rectangular ceramic cladding of 80s low-rises
        def hv(c, R): return np.array([.33, .20, .13]) * (.72 + .56 * R[..., 0:1])
        c, h, r = tiles(8, 24, (1, 1, 1), 0, (.30, .28, .25), .035, .30, seed=s, relief=4, crackp=.02, stain=.9, off=.5, hv=hv); return c, h, r
    if name == 'brick':
        def hv(c, R): return np.array([.30, .095, .055]) * (.55 + .75 * R[..., 0:1]) * np.array([1, 1, 1]) + R[..., 5:6] * .012
        c, h, r = tiles(8, 24, (1, 1, 1), 0, (.34, .32, .29), .075, .72, seed=s, relief=7, crackp=0, stain=.6, off=.5, hv=hv, bevel=.05); f = noise(90, s, 3); return c * (.75 + .5 * f[..., None]), h + f * 2.4, np.clip(r + .1, .5, 1)
    if name == 'plaster':
        a = noise(5, s, 6); f = noise(60, s + 1, 3); pe = noise(4, s + 2, 6); k = ss(.60, .615, pe); ed = np.clip(k - blur(k, 3), 0, 1) + np.clip(blur(k, 3) - k, 0, 1)
        c = mix(col((.56, .53, .44)) * (.86 + .28 * a[..., None]), np.array([.34, .32, .29]) * (.7 + .6 * f[..., None]), k); c = mix(c, (.12, .085, .05), np.clip(drips(s, 30, .6) * .42 + ss(.62, .8, noise(3, s + 7)) * .28, 0, 1)); ck = cracks(s, 14, .0011)
        return mix(c, (.09, .08, .07), ck * .7), -k * 3.2 + f * .8 + a * 1.5 - ck * 1.4, .72 + .2 * k + .06 * f - ed * .1
    if name == 'concrete':
        a = noise(3, s, 7); f = noise(100, s + 1, 3); b = noise(14, s + 2, 4); c = col((.33, .32, .30)) * (.78 + .32 * a[..., None] + .12 * b[..., None]); pit = ss(.70, .76, noise(70, s + 3, 2)); H = f * .7 + b * 1.3 - pit * 2.2
        jl = np.minimum(np.abs((yy * 2) % 1 - .5) * 1, 1); j = ss(.004, .0015, np.minimum((yy * 2) % 1, 1 - (yy * 2) % 1) / 2); hx = np.abs((xx * 4 + .5) % 1 - .5) / 4; hy = np.abs((yy * 4) % 2 - 1) ; tie = ss(.011, .009, np.hypot(hx, (np.abs((yy * 2 + .5) % 1 - .5)) / 2))
        c = mix(c, (.08, .075, .065), np.clip(drips(s, 26, .7) * .5 + j * .5 + tie * .75 + pit * .10, 0, 1)); return c, H - j * 3 - tie * 5, .80 + .1 * f - .18 * ss(.6, .8, a)
    if name == 'concrete_floor':
        a = noise(3, s, 7); f = noise(120, s + 1, 3); ck = cracks(s, 9, .0013); st = ss(.54, .74, noise(5, s + 5, 6)); c = col((.27, .265, .25)) * (.68 + .54 * a[..., None] + .14 * f[..., None]); c = mix(c, (.05, .045, .04), np.clip(ck * .8 + st * .42, 0, 1)); return c, f * .75 + a * 1.6 - ck * 2.6, .70 + .16 * f - st * .34
    if name == 'asphalt':
        f = noise(150, s, 2); g = noise(230, s + 1, 1); a = noise(3, s + 2, 6); ck = cracks(s, 8, .0016); pud = ss(.50, .60, noise(3, s + 9, 5) - ck * .1); c = col((.075, .074, .076)) * (.5 + .7 * f[..., None] + .35 * a[..., None]) + (g > .93)[..., None] * .07
        c = mix(c, c * .55, ss(.35, .55, noise(3, s + 9, 5))); H = (f * 3.4 + g * 1.2 - ck * 3) * (1 - pud * .97); return c * (1 - .35 * pud[..., None]), H, np.clip(.60 + .2 * f - .16 * ss(.35, .55, noise(3, s + 9, 5)), 0, 1) * (1 - pud) + .035 * pud
    if name == 'paving':
        c, h, r = tiles(8, 16, (.27, .26, .25), .14, (.08, .075, .07), .045, .62, seed=s, relief=5, off=.5, crackp=.06, stain=.8, bevel=.05); f = noise(110, s, 2); pud = ss(.60, .68, noise(3, s + 9, 5)); return c * (.75 + .5 * f[..., None]) * (1 - .4 * pud[..., None]), (h + f * 1.3) * (1 - pud * .85), np.clip(r + .08, 0, 1) * (1 - pud) + .05 * pud
    if name == 'shutter':
        t = (yy * 20) % 1; h = np.abs(np.sin(t * np.pi)) ** .6; f = noise(6, s, 6); c = col((.42, .43, .42)) * (.8 + .4 * f[..., None]); c = mix(c, (.10, .09, .08), np.clip(ss(.2, 0, np.minimum(t, 1 - t)) * .7 + drips(s, 40, .5) * .35, 0, 1)); c, H, r, k = rusty(c, h * 9, .45 + .1 * f, s + 3, .60, 7); return c, H, r
    if name == 'corr':  # container side, vertical trapezoid ribs, neutral so it can be tinted
        h = corr(9, .40, .10); f = noise(5, s, 6); fine = noise(80, s + 4, 3); c = col((.62, .62, .62)) * (.80 + .28 * f[..., None] + .08 * fine[..., None]); c = mix(c, (.16, .13, .10), np.clip(drips(s, 34, .8) * .45, 0, 1)); sc = ss(.86, .90, noise(3, s + 8, 6, fy=90)); c = mix(c, (.35, .33, .31), sc * .6)
        c, H, r, k = rusty(c, h * 26, .48 + .12 * f, s + 3, .63, 9); return c, H, r
    if name == 'metal':
        f = noise(5, s, 6); sc = ss(.80, .86, noise(4, s + 1, 6, fy=120)); c = col((.42, .42, .42)) * (.82 + .3 * f[..., None]); c = mix(c, (.55, .54, .52), sc * .4); c, H, r, k = rusty(c, f * .8 - sc * .4, .42 + .15 * f, s + 3, .64, 8); return c, H, r
    if name == 'rust': c = col((.15, .10, .075)); c, H, r, k = rusty(c, noise(20, s) * 2, np.full((N, N), .7), s + 3, .36, 6); return c, H * 1.6, r
    if name == 'plate':  # checker plate
        u, v = xx * 20, yy * 20; h = 0
        for ox, oy, sg in ((0, 0, 1), (.5, .5, -1)):
            a = (u + ox) % 1 - .5; b = (v + oy) % 1 - .5; p = (a + sg * b) / 1.414; q = (a - sg * b) / 1.414; h = np.maximum(h, ss(1, .6, np.sqrt((p / .36) ** 2 + (q / .10) ** 2)))
        f = noise(6, s, 6); c = col((.30, .30, .30)) * (.7 + .5 * f[..., None] + .35 * h[..., None]); c, H, r, k = rusty(c, h * 5, .48 + .2 * f - .16 * h, s, .60, 6); return c, H, r
    if name == 'wood': return wood(8, (.42, .25, .12), s)
    if name == 'wood_old': c, h, r = wood(7, (.23, .17, .12), s, .010); f = noise(5, s + 9); return c * (.6 + .7 * f[..., None]), h * 1.5, r + .22
    if name == 'ply': c, h, r = wood(1, (.46, .32, .18), s, .0001, .35); return c * (.85 + .3 * noise(4, s)[..., None]), h * .5, r + .1
    if name == 'paper':  # ream edges
        t = (yy * 5) % 1; ream = np.random.default_rng(s).random((5, 3))[np.floor(yy * 5).astype(int)]; ln = noise(2, s, 2, fy=400); c = col((.66, .64, .58)) * (.66 + .5 * ln[..., None]) * (.88 + .2 * ream[..., :1]); g = ss(.03, 0, np.minimum(t, 1 - t)); c = mix(c, (.10, .14, .22), g * .8); return c, ln * 2.2 - g * 3, .85 + 0 * ln
    if name == 'card':
        f = noise(70, s, 3); a = noise(4, s); st = np.sin(xx * 2 * np.pi * 150) * .5 + .5; tp = ss(.035, .032, np.abs(yy - .5)); c = col((.36, .235, .13)) * (.82 + .22 * a[..., None] + .10 * f[..., None] + .04 * st[..., None]); c = mix(c, (.50, .38, .20), tp * .75); return c, st * .25 + f * .5 + tp * .8, .82 - .5 * tp
    if name == 'ceil':
        e = np.minimum(np.minimum(xx * 4 % 1, 1 - xx * 4 % 1), np.minimum(yy * 4 % 1, 1 - yy * 4 % 1)); R, *_ = cells(4, 4, 0, s); dots = ss(.72, .78, noise(130, s, 1)); g = ss(.012, .02, e); w = ss(.60, .70, noise(4, s + 3, 5)) * (R[..., 0] < .4); ring = np.clip(1 - np.abs(noise(4, s + 3, 5) - .62) * 30, 0, 1) * (R[..., 0] < .4)
        c = col((.60, .59, .55)) * (.92 + .12 * R[..., 1:2]) - dots[..., None] * .22; c = mix(c, (.36, .25, .13), np.clip(w * .45 + ring * .35, 0, 1)); c = mix((.40, .40, .39), c, g); return c, -dots * 1.8 + g * 2.5, .9 - .35 * (1 - g)
    if name == 'tarp':
        f = noise(5, s, 5, ridged=True); w = np.sin(xx * 2 * np.pi * 160) * np.sin(yy * 2 * np.pi * 160); c = col((.5, .5, .5)) * (.72 + .5 * f[..., None] + .04 * w[..., None]); return c, blur(f, 3) * 16 + w * .3, .42 + .15 * f


NAMES = 'tile_mint tile_white tile_blue tile_floor facade brick plaster concrete concrete_floor asphalt paving shutter corr metal rust plate wood wood_old ply paper card ceil tarp'.split()
SMALL = {'rust', 'plate', 'ply', 'paper', 'card', 'ceil', 'tarp', 'metal', 'wood_old'}


def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def go(name):
    c, h, r = T(name); c = np.clip(c, 0, 1); k = 1.0
    ao = np.clip(1 + (h - blur(h, 6)) * .05, .55, 1.08); c = c * ao[..., None]
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    A = Image.fromarray((srgb(c) * 255 + .5).astype(np.uint8)); B = Image.fromarray((np.clip(np.dstack([n[..., :2] * .5 + .5, np.broadcast_to(np.clip(r, .03, 1), h.shape)]), 0, 1) * 255 + .5).astype(np.uint8))
    if name in SMALL: A = A.resize((512, 512), Image.LANCZOS); B = B.resize((512, 512), Image.LANCZOS)
    A.save(f'{OUT}/{name}_c.webp', quality=80, method=6); B.save(f'{OUT}/{name}_n.webp', quality=82, method=6)
    return name, [round(float(x), 4) for x in c.mean((0, 1))], (os.path.getsize(f'{OUT}/{name}_c.webp') + os.path.getsize(f'{OUT}/{name}_n.webp')) // 1024


if __name__ == '__main__':
    names = sys.argv[2:] or NAMES; p = OUT + '/avg.json'; avg = json.load(open(p)) if os.path.exists(p) else {}
    with Pool(4) as pool:
        tot = 0
        for n, a, k in pool.imap_unordered(go, names): avg[n] = a; tot += k
    json.dump(avg, open(p, 'w'), indent=0); print(len(names), 'textures', tot, 'KB')
