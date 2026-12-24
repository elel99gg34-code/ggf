"""탈(mask) sculpting: every mask is a numeric height field + paint layer.

Coordinates: y in [-1,1] bottom->top, x in the same unit (half face height).
sculpt(name, n) -> dict(height, albedo, rough, metal, alpha outline half-width)
"""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

N = 512
rng = np.random.default_rng(7)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(n, scale, seed, octaves=4):
    r = np.random.default_rng(seed)
    out = np.zeros((n, n))
    amp = 1.0
    tot = 0
    for o in range(octaves):
        c = max(2, int(scale * 2 ** o))
        g = r.random((c + 3, c + 3))
        yy, xx = np.mgrid[0:n, 0:n] / n * c
        out += amp * map_coordinates(g, [yy + 1, xx + 1], order=3, mode='reflect')
        tot += amp
        amp *= 0.5
    return out / tot


def seg_dist(X, Y, pts):
    """distance to polyline and param along it (0..1)"""
    pts = np.asarray(pts, float)
    best = np.full(X.shape, 1e9)
    par = np.zeros(X.shape)
    m = len(pts) - 1
    for i in range(m):
        a, b = pts[i], pts[i + 1]
        d = b - a
        L = d @ d + 1e-12
        t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / L, 0, 1)
        q = np.hypot(X - a[0] - t * d[0], Y - a[1] - t * d[1])
        w = q < best
        best = np.where(w, q, best)
        par = np.where(w, (i + t) / m, par)
    return best, par


def curve(pts, n=24):
    """catmull-rom resample"""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    k = len(p) - 3
    for i in range(k):
        for t in np.linspace(0, 1, max(2, n // k), endpoint=(i == k - 1)):
            a, b, c, d = p[i:i + 4]
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def mir(pts):
    return [(-x, y) for x, y in pts]


class Mask:
    def __init__(self, width=0.74, jaw=0.62, brow=0.95, depth=0.62, chin=0.0):
        n = N
        v = np.linspace(1, -1, n)[:, None] * np.ones((1, n))
        u = np.linspace(-1, 1, n)[None, :] * np.ones((n, 1))
        # outline: superellipse with separate jaw/brow fullness
        full = np.where(v < 0, jaw, brow)
        p = 2.0 + full * 0.9
        W = width * np.maximum(1e-3, 1 - np.abs(v * 0.988) ** p) ** (1 / 2.25)
        self.W = W[:, 0]
        self.X = u * W
        self.Y = v
        self.u, self.v = u, v
        z = depth * (np.sqrt(np.maximum(0, 1 - 0.93 * u ** 2)) - 0.26)
        z *= 1 - 0.30 * np.abs(v) ** 2.2
        self.z = z
        self.col = np.ones((n, n, 3)) * 0.5
        self.rough = np.full((n, n), 0.62)
        self.metal = np.zeros((n, n))
        self.wearable = np.ones((n, n))

    # --- sculpt
    def bump(self, x, y, sx, sy, a, rot=0, p=2):
        c, s = np.cos(rot), np.sin(rot)
        dx, dy = self.X - x, self.Y - y
        q = np.abs((dx * c + dy * s) / sx) ** p + np.abs((-dx * s + dy * c) / sy) ** p
        self.z += a * np.exp(-q)

    def ridge(self, pts, w, a, taper=True, sharp=2):
        d, t = seg_dist(self.X, self.Y, curve(pts))
        k = np.sin(np.pi * np.clip(t, 0.0, 1)) ** 0.5 if taper else 1
        self.z += a * k * np.exp(-(d / w) ** sharp)

    def nose(self, top=0.22, tip=-0.12, w=0.13, h=0.26, bulb=1.0):
        X, Y = self.X, self.Y
        t = np.clip((top - Y) / (top - tip), 0, 1)
        prof = h * (0.18 + 0.82 * t ** 1.25)
        ww = w * (0.55 + 0.45 * t)
        fall = np.where(Y < tip, np.exp(-((Y - tip) / 0.055) ** 2), 1) * smooth(top + 0.1, top - 0.02, Y)
        self.z += prof * np.exp(-np.abs(X / ww) ** 2.3) * fall
        self.bump(w * 0.95, tip + 0.03, w * 0.55, 0.07, h * 0.42 * bulb)
        self.bump(-w * 0.95, tip + 0.03, w * 0.55, 0.07, h * 0.42 * bulb)

    def hole(self, inside, depth=0.10, soft=0.012, lip=0.02, lipw=0.03):
        """inside: signed distance-like field (<0 inside)"""
        self.z += lip * np.exp(-(np.maximum(inside, 0) / lipw) ** 2)
        k = smooth(soft, -soft, inside)
        self.z -= (depth + lip) * k
        self.col = self.col * (1 - k[..., None]) + np.array([0.012, 0.010, 0.009]) * k[..., None]
        self.rough = self.rough * (1 - k) + 0.95 * k
        self.wearable *= 1 - k
        return k

    def slit(self, pts, w, depth=0.09, lip=0.02, lipw=0.03, taper=0.75):
        d, t = seg_dist(self.X, self.Y, curve(pts))
        ww = w * (1 - taper * np.abs(2 * t - 1) ** 2.2)
        return self.hole(d - ww, depth, 0.008, lip, lipw)

    # --- paint
    def paint(self, k, c, rough=None, metal=None):
        c = np.asarray(c, float)
        self.col = self.col * (1 - k[..., None]) + c * k[..., None]
        if rough is not None:
            self.rough = self.rough * (1 - k) + rough * k
        if metal is not None:
            self.metal = self.metal * (1 - k) + metal * k

    def dot(self, x, y, r, c, soft=0.02, **kw):
        d = np.hypot(self.X - x, self.Y - y)
        self.paint(smooth(r + soft, r - soft, d), c, **kw)

    def stroke(self, pts, w, c, taper=0.8, soft=0.012, **kw):
        d, t = seg_dist(self.X, self.Y, curve(pts))
        ww = w * (1 - taper * np.abs(2 * t - 1) ** 2)
        self.paint(smooth(ww + soft, ww - soft, d), c, **kw)

    def finish(self, wood=(0.32, 0.17, 0.08), chip=0.5, grain=1.0, seed=1):
        n = N
        # wood grain
        g = noise(n, 5, seed, 3)
        gr = np.sin((self.X * 26 + g * 9) * 2.2 + self.Y * 1.5) * 0.5 + 0.5
        fine = noise(n, 60, seed + 3, 2)
        h = self.z
        lap = h - gaussian_filter(h, 5)
        lap2 = h - gaussian_filter(h, 18)
        # paint wears off on raised edges
        wear = smooth(0.006, 0.02, lap + 0.012 * (noise(n, 22, seed + 9, 3) - 0.5) * 2) * chip
        chips = smooth(0.70, 0.74, noise(n, 16, seed + 5, 4)) * chip * 0.9
        k = np.clip(np.maximum(wear, chips), 0, 1) * self.wearable
        woodc = np.asarray(wood) * (0.65 + 0.7 * gr[..., None])
        self.col = self.col * (1 - k[..., None]) + woodc * k[..., None]
        self.rough = np.clip(self.rough + k * 0.18 + (fine - 0.5) * 0.18, 0.12, 1)
        self.metal *= 1 - k
        # cavity dirt / AO
        ao = np.clip(1 + lap2 * 7.5, 0.25, 1.12)
        dirt = noise(n, 9, seed + 1, 4)
        self.col = self.col * ao[..., None] * (0.84 + 0.30 * dirt[..., None])
        self.z = self.z + (gr - 0.5) * 0.0022 * grain - chips * self.wearable * 0.0035
        self.ao = np.clip(ao, 0.3, 1)
        return self


# ---------------------------------------------------------------- the cast
SKIN_RED = (0.36, 0.115, 0.05)


def mumyeong():
    """player: 무명탈 – plain undyed wood-white face, one crack"""
    m = Mask(0.72, 0.42, 0.95, 0.60)
    m.col[:] = (0.74, 0.71, 0.65)
    m.nose(0.20, -0.14, 0.095, 0.20, 0.6)
    m.ridge([(0.10, 0.26), (0.30, 0.33), (0.52, 0.25)], 0.07, 0.05)
    m.ridge([(-0.10, 0.26), (-0.30, 0.33), (-0.52, 0.25)], 0.07, 0.05)
    m.bump(0.33, -0.10, 0.2, 0.2, 0.05); m.bump(-0.33, -0.10, 0.2, 0.2, 0.05)
    for s in (1, -1):
        m.slit([(s * 0.13, 0.125), (s * 0.30, 0.165), (s * 0.48, 0.13)], 0.026, 0.10)
    m.slit([(-0.17, -0.48), (0, -0.465), (0.17, -0.48)], 0.014, 0.05, 0.03, 0.05)
    m.bump(0, -0.72, 0.2, 0.12, 0.05)
    # crack
    m.slit([(0.24, 0.98), (0.20, 0.72), (0.28, 0.55), (0.23, 0.36)], 0.009, 0.03, 0.0)
    return m.finish(chip=0.45, seed=11)


def choraengi():
    m = Mask(0.70, 0.30, 0.9, 0.62)
    m.col[:] = (0.40, 0.17, 0.075)
    m.nose(0.18, -0.14, 0.10, 0.30, 1.2)
    # bulging round eyes, skewed brows
    for s in (1, -1):
        m.bump(s * 0.29, 0.16, 0.17, 0.15, 0.14, p=2.5)
        d = np.hypot((m.X - s * 0.29) / 1.15, m.Y - 0.16)
        m.paint(smooth(0.125, 0.105, d), (0.72, 0.62, 0.42))
        m.hole(d - 0.052, 0.10, 0.008, 0.015)
        y0 = 0.40 if s > 0 else 0.33
        m.ridge([(s * 0.10, y0 - 0.07), (s * 0.30, y0 + 0.06), (s * 0.54, y0 - 0.02)], 0.055, 0.075)
        m.stroke([(s * 0.10, y0 - 0.06), (s * 0.30, y0 + 0.07), (s * 0.54, y0 - 0.01)], 0.035, (0.02, 0.016, 0.014))
    # lopsided grin
    d, t = seg_dist(m.X, m.Y, curve([(-0.40, -0.27), (-0.18, -0.47), (0.10, -0.50), (0.36, -0.38)]))
    m.hole(d - 0.075 * (1 - 0.7 * np.abs(2 * t - 0.8) ** 2), 0.11, 0.01, 0.05, 0.05)
    for i, x in enumerate((-0.22, -0.10, 0.03, 0.15)):
        k = smooth(0.008, -0.008, np.maximum(np.abs(m.X - x) - 0.045, np.abs(m.Y + 0.415 + 0.05 * (i in (1, 2))) - 0.032))
        m.z += 0.075 * k; m.paint(k, (0.70, 0.62, 0.45), 0.4)
    for s in (1, -1):
        m.ridge([(s * 0.24, -0.02), (s * 0.46, -0.16), (s * 0.50, -0.40)], 0.05, 0.05)
        m.ridge([(s * 0.42, 0.10), (s * 0.60, 0.02)], 0.02, 0.025)
        m.ridge([(s * 0.42, 0.04), (s * 0.58, -0.06)], 0.02, 0.025)
    m.ridge([(-0.30, 0.62), (0, 0.56), (0.30, 0.62)], 0.03, 0.03)
    m.ridge([(-0.26, 0.74), (0, 0.69), (0.26, 0.74)], 0.03, 0.03)
    m.bump(0, -0.80, 0.16, 0.10, 0.10)
    return m.finish(chip=0.35, seed=21)


def halmi():
    m = Mask(0.76, 0.55, 0.9, 0.58)
    m.col[:] = (0.13, 0.062, 0.036)
    m.nose(0.14, -0.12, 0.12, 0.17, 1.1)
    for s in (1, -1):
        d = np.hypot((m.X - s * 0.30), m.Y - 0.14)
        m.z += 0.07 * np.exp(-((d - 0.15) / 0.045) ** 2)
        m.paint(smooth(0.13, 0.11, d), (0.55, 0.10, 0.04))
        m.hole(d - 0.075, 0.10, 0.01, 0.02)
        m.stroke([(s * 0.12, 0.34), (s * 0.32, 0.42), (s * 0.55, 0.33)], 0.022, (0.55, 0.50, 0.42))
        for i in range(4):
            m.ridge([(s * (0.22 + 0.09 * i), -0.10 - 0.05 * i), (s * (0.30 + 0.1 * i), -0.30), (s * (0.24 + 0.09 * i), -0.62 + 0.06 * i)], 0.022, 0.032)
    d, t = seg_dist(m.X, m.Y, curve([(-0.24, -0.42), (0, -0.40), (0.24, -0.42)]))
    m.hole(d - 0.11 * (1 - 0.6 * np.abs(2 * t - 1) ** 2), 0.11, 0.01, 0.055, 0.05)
    k = smooth(0.008, -0.008, np.maximum(np.abs(m.X - 0.07) - 0.045, np.abs(m.Y + 0.33) - 0.04))
    m.z += 0.08 * k; m.paint(k, (0.62, 0.52, 0.33), 0.4)
    for y in (0.54, 0.66, 0.78):
        m.ridge([(-0.38, y - 0.02), (-0.15, y + 0.04), (0, y), (0.15, y + 0.04), (0.38, y - 0.02)], 0.026, 0.035)
    # white age dots
    for a in np.linspace(0, 2 * np.pi, 11, endpoint=False):
        m.dot(0.55 * np.cos(a) * 0.98, 0.02 + 0.70 * np.sin(a), 0.026, (0.62, 0.57, 0.48), 0.008)
    m.dot(0, 0.40, 0.034, (0.55, 0.10, 0.04), 0.01)
    return m.finish(chip=0.3, seed=31)


def malttugi():
    m = Mask(0.78, 0.7, 0.95, 0.60)
    m.col[:] = (0.42, 0.045, 0.028)
    m.nose(0.22, -0.16, 0.17, 0.42, 1.3)
    r = np.random.default_rng(5)
    for s in (1, -1):
        m.bump(s * 0.33, 0.18, 0.18, 0.13, 0.10, p=2.6)
        d = np.hypot((m.X - s * 0.33) / 1.5, m.Y - 0.18)
        m.paint(smooth(0.105, 0.09, d), (0.80, 0.74, 0.60))
        m.hole(d - 0.045, 0.10, 0.008, 0.015)
        m.ridge([(s * 0.10, 0.32), (s * 0.34, 0.45), (s * 0.62, 0.36)], 0.075, 0.13)
        m.stroke([(s * 0.10, 0.33), (s * 0.34, 0.46), (s * 0.62, 0.37)], 0.055, (0.015, 0.012, 0.012))
    # festive lumps
    for x, y in [(0, 0.62), (0.30, 0.70), (-0.30, 0.70), (0.52, -0.14), (-0.52, -0.14), (0.42, -0.52), (-0.42, -0.52), (0, -0.82)]:
        d = np.hypot(m.X - x, m.Y - y)
        m.z += 0.085 * np.sqrt(np.maximum(0, 1 - (d / 0.095) ** 2))
        m.paint(smooth(0.095, 0.075, d), (0.62, 0.42, 0.10), 0.35, 0.75)
    d, t = seg_dist(m.X, m.Y, curve([(-0.32, -0.40), (0, -0.50), (0.32, -0.40)]))
    m.paint(smooth(0.13, 0.115, d), (0.03, 0.02, 0.02))
    m.hole(d - 0.055 * (1 - 0.6 * np.abs(2 * t - 1) ** 2), 0.10, 0.01, 0.05, 0.05)
    return m.finish(chip=0.4, seed=41)


def gaksi():
    m = Mask(0.70, 0.45, 0.95, 0.56)
    m.col[:] = (0.80, 0.76, 0.70)
    m.rough[:] = 0.38
    m.nose(0.20, -0.13, 0.075, 0.17, 0.45)
    for s in (1, -1):
        m.bump(s * 0.30, 0.12, 0.17, 0.09, 0.055)
        m.slit([(s * 0.13, 0.085), (s * 0.30, 0.060), (s * 0.48, 0.115)], 0.019, 0.09, 0.02)
        m.stroke([(s * 0.12, 0.295), (s * 0.30, 0.375), (s * 0.50, 0.315)], 0.016, (0.02, 0.016, 0.016))
        m.bump(s * 0.34, -0.18, 0.2, 0.2, 0.055)
        m.dot(s * 0.40, -0.20, 0.088, (0.62, 0.03, 0.03), 0.012)
    m.dot(0, 0.52, 0.062, (0.62, 0.03, 0.03), 0.010)
    m.bump(0, -0.44, 0.13, 0.07, 0.055)
    m.stroke([(-0.125, -0.43), (-0.05, -0.405), (0, -0.42), (0.05, -0.405), (0.125, -0.43)], 0.034, (0.50, 0.02, 0.025), 0.7)
    m.stroke([(-0.10, -0.465), (0, -0.485), (0.10, -0.465)], 0.032, (0.50, 0.02, 0.025), 0.6)
    m.slit([(-0.11, -0.44), (0, -0.45), (0.11, -0.44)], 0.007, 0.03, 0.0)
    # painted hairline
    hl = m.Y - (0.72 - 0.55 * np.abs(m.X) ** 2.2 + 0.05 * np.exp(-(m.X / 0.05) ** 2))
    m.paint(smooth(-0.01, 0.01, hl), (0.022, 0.018, 0.018), 0.45)
    m.z += 0.02 * smooth(-0.01, 0.02, hl)
    m.bump(0, -0.74, 0.17, 0.11, 0.04)
    return m.finish(chip=0.22, seed=51)


def baekjeong():
    m = Mask(0.79, 0.85, 0.85, 0.62)
    m.col[:] = (0.23, 0.085, 0.042)
    m.nose(0.16, -0.15, 0.15, 0.28, 1.25)
    for s in (1, -1):
        m.ridge([(s * 0.07, 0.20), (s * 0.28, 0.35), (s * 0.58, 0.36)], 0.09, 0.15)
        m.slit([(s * 0.15, 0.10), (s * 0.33, 0.17), (s * 0.54, 0.13)], 0.030, 0.12)
        m.stroke([(s * 0.08, 0.25), (s * 0.28, 0.39), (s * 0.58, 0.40)], 0.045, (0.018, 0.014, 0.013))
        m.ridge([(s * 0.20, -0.04), (s * 0.44, -0.20), (s * 0.46, -0.50)], 0.055, 0.075)
        for i in range(3):
            m.ridge([(s * 0.50, 0.10 - i * 0.07), (s * 0.70, 0.17 - i * 0.12)], 0.018, 0.03)
    for y, a in ((0.52, 0.06), (0.65, 0.05), (0.77, 0.04)):
        m.ridge([(-0.42, y + 0.05), (-0.18, y + 0.02), (0, y - 0.07), (0.18, y + 0.02), (0.42, y + 0.05)], 0.034, a)
    m.ridge([(0, 0.22), (0.02, 0.44)], 0.03, 0.07); m.ridge([(-0.07, 0.22), (-0.08, 0.42)], 0.02, 0.05)
    d, t = seg_dist(m.X, m.Y, curve([(-0.38, -0.36), (-0.2, -0.46), (0, -0.48), (0.2, -0.46), (0.38, -0.36)]))
    m.hole(d - 0.075 * (1 - 0.55 * np.abs(2 * t - 1) ** 2), 0.11, 0.01, 0.055, 0.05)
    for i in range(7):
        x = -0.255 + 0.085 * i
        k = smooth(0.006, -0.006, np.maximum(np.abs(m.X - x) - 0.034, np.abs(m.Y + 0.415 + 0.045 * (1 - (x / 0.3) ** 2)) - 0.034))
        m.z += 0.08 * k; m.paint(k, (0.60, 0.50, 0.32), 0.4)
    # scar
    m.stroke([(-0.62, 0.42), (-0.42, 0.05), (-0.36, -0.22)], 0.014, (0.52, 0.30, 0.20), 0.5)
    m.slit([(-0.62, 0.42), (-0.42, 0.05), (-0.36, -0.22)], 0.006, 0.02, 0.012)
    m.bump(0, -0.80, 0.24, 0.10, 0.09)
    return m.finish(chip=0.35, seed=61)


def seonbi():
    m = Mask(0.71, 0.40, 0.95, 0.60)
    m.col[:] = (0.50, 0.225, 0.105)
    m.nose(0.24, -0.15, 0.10, 0.26, 0.9)
    for s in (1, -1):
        m.ridge([(s * 0.05, 0.22), (s * 0.24, 0.34), (s * 0.54, 0.46)], 0.06, 0.11)
        m.stroke([(s * 0.07, 0.245), (s * 0.26, 0.37), (s * 0.56, 0.49)], 0.030, (0.018, 0.014, 0.013))
        m.bump(s * 0.30, 0.15, 0.17, 0.11, 0.08)
        m.slit([(s * 0.14, 0.10), (s * 0.30, 0.18), (s * 0.49, 0.20)], 0.036, 0.11)
        m.ridge([(s * 0.18, -0.06), (s * 0.36, -0.24), (s * 0.34, -0.50)], 0.035, 0.05)
        m.bump(s * 0.44, -0.12, 0.13, 0.11, 0.05)
    m.ridge([(0.035, 0.26), (0.05, 0.46)], 0.02, 0.05); m.ridge([(-0.035, 0.26), (-0.05, 0.46)], 0.02, 0.05)
    d, t = seg_dist(m.X, m.Y, curve([(-0.22, -0.46), (0, -0.40), (0.22, -0.46)]))
    m.hole(d - 0.034 * (1 - 0.6 * np.abs(2 * t - 1) ** 2), 0.09, 0.008, 0.04, 0.045)
    # moustache + goatee painted
    ink = (0.02, 0.016, 0.015)
    for s in (1, -1):
        m.stroke([(s * 0.03, -0.29), (s * 0.18, -0.33), (s * 0.36, -0.50)], 0.026, ink, 0.9)
    m.stroke([(0, -0.58), (0, -0.95)], 0.07, ink, 0.6)
    return m.finish(chip=0.3, seed=71)


def yangban():
    m = Mask(0.80, 0.75, 0.95, 0.66)
    m.col[:] = (0.55, 0.255, 0.10)
    m.rough[:] = 0.45
    m.nose(0.22, -0.13, 0.15, 0.36, 1.3)
    for s in (1, -1):
        m.bump(s * 0.44, -0.10, 0.21, 0.17, 0.12)
        m.bump(s * 0.32, 0.20, 0.22, 0.08, 0.07)
        # crescent smiling eyes
        m.slit([(s * 0.13, 0.10), (s * 0.33, 0.185), (s * 0.55, 0.075)], 0.026, 0.11, 0.03)
        m.ridge([(s * 0.12, 0.36), (s * 0.34, 0.47), (s * 0.60, 0.36)], 0.05, 0.05)
        m.stroke([(s * 0.13, 0.37), (s * 0.34, 0.49), (s * 0.60, 0.38)], 0.026, (0.02, 0.016, 0.014))
        m.ridge([(s * 0.22, -0.06), (s * 0.46, -0.28), (s * 0.50, -0.46)], 0.04, 0.06)
        for i in range(3):
            m.ridge([(s * 0.56, 0.09 - i * 0.06), (s * 0.74, 0.16 - i * 0.12)], 0.016, 0.028)
    d, t = seg_dist(m.X, m.Y, curve([(-0.42, -0.34), (-0.2, -0.50), (0, -0.54), (0.2, -0.50), (0.42, -0.34)]))
    m.hole(d - 0.055 * (1 - 0.6 * np.abs(2 * t - 1) ** 2), 0.12, 0.01, 0.05, 0.05)
    m.ridge([(-0.36, 0.66), (0, 0.61), (0.36, 0.66)], 0.032, 0.04)
    m.ridge([(-0.30, 0.78), (0, 0.74), (0.30, 0.78)], 0.032, 0.035)
    ink = (0.03, 0.022, 0.018)
    m.stroke([(0, -0.74), (0, -0.99)], 0.09, ink, 0.5)
    m.bump(0, -0.77, 0.22, 0.11, 0.09)
    return m.finish(chip=0.28, seed=81)


def bangsangsi():
    """four golden eyes"""
    m = Mask(0.88, 0.95, 1.0, 0.64)
    m.col[:] = (0.055, 0.020, 0.018)
    m.nose(0.10, -0.20, 0.17, 0.32, 1.35)
    gold = (0.95, 0.62, 0.16)
    red = (0.45, 0.02, 0.015)
    for s in (1, -1):
        for (ex, ey, r, tilt) in ((0.33, 0.10, 0.135, 0.25), (0.31, 0.47, 0.125, 0.30)):
            c, q = np.cos(s * tilt), np.sin(s * tilt)
            dx, dy = m.X - s * ex, m.Y - ey
            a = (dx * c + dy * q) / 1.55; b = -dx * q + dy * c
            d = np.hypot(a, b)
            m.z += 0.13 * np.sqrt(np.maximum(0, 1 - (d / (r * 1.12)) ** 2))
            m.z += 0.05 * np.exp(-((d - r * 1.22) / 0.03) ** 2)
            m.paint(smooth(r * 1.42, r * 1.32, d), red, 0.5)
            m.paint(smooth(r * 1.08, r * 1.02, d), gold, 0.20, 1.0)
            m.hole(np.hypot(dx, dy) - r * 0.40, 0.12, 0.008, 0.01)
            m.ridge([(s * (ex - 0.24), ey + 0.13), (s * ex, ey + 0.21), (s * (ex + 0.27), ey + 0.23)], 0.045, 0.08)
            m.stroke([(s * (ex - 0.24), ey + 0.125), (s * ex, ey + 0.205), (s * (ex + 0.27), ey + 0.225)], 0.026, gold, 0.6, rough=0.3, metal=1.0)
        m.ridge([(s * 0.22, -0.10), (s * 0.52, -0.22), (s * 0.60, -0.52)], 0.06, 0.09)
        m.stroke([(s * 0.26, -0.14), (s * 0.54, -0.24), (s * 0.62, -0.52)], 0.022, red, 0.6)
    d, t = seg_dist(m.X, m.Y, curve([(-0.46, -0.42), (-0.2, -0.53), (0, -0.55), (0.2, -0.53), (0.46, -0.42)]))
    m.paint(smooth(0.175, 0.16, d), red, 0.5)
    m.hole(d - 0.095 * (1 - 0.4 * np.abs(2 * t - 1) ** 2), 0.13, 0.01, 0.06, 0.05)
    for i in range(9):
        x = -0.34 + 0.085 * i
        big = 0.030 if i in (1, 7) else 0
        yc = -0.545 + 0.35 * x * x
        for yy, sg in ((yc + 0.062, 1), (yc - 0.062, -1)):
            k = smooth(0.006, -0.006, np.maximum(np.abs(m.X - x) - 0.036, np.abs(m.Y - yy + sg * big) - 0.030 - big))
            m.z += 0.10 * k; m.paint(k, gold if big else (0.66, 0.58, 0.42), 0.35, 1.0 if big else 0.0)
    m.bump(0, 0.30, 0.10, 0.16, 0.06)
    for y in (0.80, 0.90):
        m.stroke([(-0.40, y - 0.02), (0, y - 0.07), (0.40, y - 0.02)], 0.014, gold, 0.4, rough=0.3, metal=1.0)
    m.bump(0, -0.86, 0.26, 0.09, 0.08)
    return m.finish(chip=0.22, seed=91)


CAST = dict(mumyeong=mumyeong, choraengi=choraengi, halmi=halmi, malttugi=malttugi, gaksi=gaksi,
            baekjeong=baekjeong, seonbi=seonbi, yangban=yangban, bangsangsi=bangsangsi)


def build(name, gw=44, gh=54, half_h=0.118):
    """-> mesh (pos, nrm, uv, idx) in metres (z forward, origin = mask centre) and texture tiles (512)"""
    m = CAST[name]()
    s = half_h
    gu = np.linspace(-1, 1, gw)
    gv = np.linspace(1, -1, gh)
    U, V = np.meshgrid(gu, gv)
    r = (1 - V) / 2 * (N - 1)
    c = (U + 1) / 2 * (N - 1)
    zs = gaussian_filter(m.z, 2.0)
    Zl = map_coordinates(zs, [r, c], order=1)
    Wl = np.interp(r[:, 0], np.arange(N), m.W)[:, None]
    P = np.stack([U * Wl * s, V * s, Zl * s], -1)
    # detail normal map: full height minus what the mesh already carries
    rr, cc = np.mgrid[0:N, 0:N] / (N - 1)
    Zup = map_coordinates(Zl, [rr * (gh - 1), cc * (gw - 1)], order=1)
    det = gaussian_filter(m.z - Zup, 0.6)
    px = (2 * m.W[:, None] / N)
    dzdx = np.gradient(det, axis=1) / px
    dzdy = -np.gradient(det, axis=0) / (2.0 / N)
    nr = np.stack([-dzdx, -dzdy, np.ones_like(dzdx)], -1)
    nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    pos = P.reshape(-1, 3)
    uv = np.stack([0.02 + 0.96 * (U + 1) / 2, 0.02 + 0.96 * (1 - V) / 2], -1).reshape(-1, 2)
    idx = []
    for j in range(gh - 1):
        for i in range(gw - 1):
            a = j * gw + i
            idx += [a, a + gw, a + 1, a + 1, a + gw, a + gw + 1]
    # normals of the grid
    n = np.cross(np.gradient(P, axis=1), -np.gradient(P, axis=0))
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    nrm = n.reshape(-1, 3)
    # rim going back so the mask reads as a thick carved shell
    ring = [i for i in range(gw)] + [j * gw + gw - 1 for j in range(1, gh)] + [(gh - 1) * gw + i for i in range(gw - 2, -1, -1)] + [j * gw for j in range(gh - 2, 0, -1)]
    base = len(pos)
    rp = pos[ring]
    d = rp.copy(); d[:, 2] = 0
    dn = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9)
    back = rp * np.array([0.97, 0.97, 1]) - np.array([0, 0, 0.022])
    pos = np.vstack([pos, rp, back])
    nrm = np.vstack([nrm, dn, dn])
    uv = np.vstack([uv, uv[ring], uv[ring]])
    L = len(ring)
    for k in range(L):
        a, b = base + k, base + (k + 1) % L
        idx += [a, b, a + L, b, b + L, a + L]
    return dict(pos=pos, nrm=nrm, uv=uv, idx=np.array(idx, np.uint32)), dict(
        albedo=np.clip(m.col, 0, 1), rough=m.rough, metal=m.metal, ao=m.ao, normal=nr)


if __name__ == '__main__':
    import sys
    from PIL import Image
    tiles = []
    for k in CAST:
        g, t = build(k)
        # simple lit preview
        full = CAST[k]()
        z = gaussian_filter(full.z, 0.8)
        px = 2 * full.W[:, None] / N
        nx = -np.gradient(z, axis=1) / px; ny = np.gradient(z, axis=0) / (2 / N)
        nn = np.stack([nx, ny, np.ones_like(nx)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
        l = np.array([-0.5, 0.6, 0.65]); l /= np.linalg.norm(l)
        dif = np.clip(nn @ l, 0, 1)[..., None]
        h = np.clip(nn @ ((l + [0, 0, 1]) / np.linalg.norm(l + [0, 0, 1])), 0, 1)[..., None] ** 30
        c = t['albedo'] * (0.25 + 1.6 * dif) + 0.12 * h
        # warp to outline
        img = np.zeros((N, N, 3)) + 0.12
        xs = np.linspace(-1, 1, N)
        for r in range(N):
            u = xs / full.W[r]
            ok = np.abs(u) <= 1
            for q in range(3):
                img[r, ok, q] = np.interp(u[ok], np.linspace(-1, 1, N), c[r, :, q])
        tiles.append((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    w = 5
    while len(tiles) % w: tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[i:i + w]) for i in range(0, len(tiles), w)]
    Image.fromarray(np.vstack(rows)).resize((1500, 600)).save(sys.argv[1])
