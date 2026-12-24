"""hard-surface kit on top of bpy: profiles, lofts, booleans, bevels -> GLB; vertex AO comes from tools/bake
units: centimetres. +Y forward (muzzle), +Z up, +X right. origin = firing-hand palm."""
import bpy, bmesh, math, sys, os
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../chars'))
from glb import GLB

MATS = dict(  # linear colour, roughness, metalness
    metal=((0.030, 0.031, 0.034), 0.42, 0.90), dark=((0.010, 0.010, 0.011), 0.55, 0.75), steel=((0.36, 0.36, 0.37), 0.28, 1.0),
    edge=((0.20, 0.20, 0.205), 0.34, 1.0), poly=((0.016, 0.0165, 0.018), 0.62, 0.0), rubber=((0.010, 0.010, 0.010), 0.88, 0.0),
    tan=((0.19, 0.135, 0.085), 0.66, 0.0), olive=((0.052, 0.056, 0.036), 0.68, 0.0), wood=((0.20, 0.075, 0.028), 0.42, 0.0), woodedge=((0.30, 0.13, 0.05), 0.46, 0.0),
    brass=((0.72, 0.45, 0.14), 0.27, 1.0), glass=((0.02, 0.035, 0.05), 0.05, 0.0), red=((0.42, 0.012, 0.010), 0.55, 0.0), white=((0.62, 0.60, 0.56), 0.6, 0.0),
    blade=((0.58, 0.59, 0.61), 0.16, 1.0), alu=((0.52, 0.53, 0.55), 0.30, 1.0), horn=((0.045, 0.030, 0.020), 0.30, 0.0), bamboo=((0.42, 0.27, 0.10), 0.45, 0.0),
    cord=((0.028, 0.026, 0.030), 0.9, 0.0), soju=((0.045, 0.24, 0.07), 0.06, 0.0), liquid=((0.30, 0.16, 0.03), 0.1, 0.0), rag=((0.48, 0.43, 0.34), 0.95, 0.0), paint=((0.12, 0.16, 0.13), 0.55, 0.1),
    blue=((0.03, 0.08, 0.30), 0.5, 0.0), dot=((1.0, 0.05, 0.02), 0.3, 0.0), feather=((0.55, 0.52, 0.46), 0.9, 0.0), black=((0.004, 0.004, 0.004), 0.9, 0.0), silver=((0.62, 0.60, 0.57), 0.24, 1.0))
EDGE = dict(metal='edge', dark='edge', wood='woodedge')


def fil(pts, n=5):
    """2-D polygon with per-corner fillet radius: (a, b[, r])"""
    out = []; m = len(pts)
    for i in range(m):
        p = np.array(pts[i][:2], float); r = pts[i][2] if len(pts[i]) > 2 else 0
        if r <= 0: out.append(tuple(p)); continue
        a = np.array(pts[i - 1][:2], float); b = np.array(pts[(i + 1) % m][:2], float)
        u = (a - p) / np.linalg.norm(a - p); v = (b - p) / np.linalg.norm(b - p)
        ang = math.acos(np.clip(u @ v, -1, 1)); d = r / math.tan(ang / 2)
        d = min(d, 0.48 * np.linalg.norm(a - p), 0.48 * np.linalg.norm(b - p))
        for k in range(n + 1):
            t = k / n
            q = (1 - t) ** 2 * (p + u * d) + 2 * t * (1 - t) * p + t ** 2 * (p + v * d); out.append(tuple(q))
    return out


class Kit:
    def __init__(self, name):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name = name; self.parts = {}; self.pivots = {'body': (0, 0, 0)}; self.cur = 'body'; self.marks = {}; self.last = None; self.mats = []

    def part(self, n, pivot=(0, 0, 0)):
        self.cur = n
        if n not in self.pivots or n != 'body': self.pivots.setdefault(n, pivot)
        return self

    def mark(self, n, x, y, z): self.marks[n] = (x, y, z)

    def _m(self, n):
        if n not in self.mats: self.mats.append(n)
        return self.mats.index(n)

    def add(self, verts, faces, mat, bev=0.0, seg=2, angle=32, smooth=40, edge=None):
        me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.validate(); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(ob)
        i = self._m(mat)
        ob['mat'] = i; ob['bev'] = bev; ob['seg'] = seg; ob['ang'] = angle; ob['smooth'] = smooth; ob['edge'] = self._m(edge or EDGE.get(mat, mat))
        self.parts.setdefault(self.cur, []).append(ob); self.last = ob
        return ob

    def cut(self, ob=None, target=None):
        """turn the last-added object into a boolean cutter for `target` (default: the one before)"""
        lst = self.parts[self.cur]; c = ob or lst[-1]; lst.remove(c) if c in lst else None
        t = target or lst[-1]
        md = t.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.solver = 'EXACT'; md.object = c
        c.hide_render = True; self.last = t
        return t

    # ---- primitives
    def prof(self, pts, w, mat='metal', bev=0.12, x=0, **k):
        """side profile (y,z) extruded across x"""
        p = fil(pts); n = len(p)
        v = [(x - w / 2, a, b) for a, b in p] + [(x + w / 2, a, b) for a, b in p]
        f = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.add(v, f, mat, bev, **k)

    def ext(self, pts, y0, y1, mat='metal', bev=0.12, **k):
        """cross-section (x,z) extruded along y"""
        p = fil(pts); n = len(p)
        v = [(a, y0, b) for a, b in p] + [(a, y1, b) for a, b in p]
        f = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.add(v, f, mat, bev, **k)

    def box(self, x, y, z, sx, sy, sz, mat='metal', bev=0.08, **k):
        X, Y, Z = sx / 2, sy / 2, sz / 2
        v = [(x + a * X, y + b * Y, z + c * Z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
        return self.add(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, bev, **k)

    def rev(self, prof, mat='metal', x=0, z=0, y=0, axis='y', seg=22, bev=0.0, **k):
        """surface of revolution; prof = [(t, r)] along the axis"""
        v = []; m = len(prof)
        for t, r in prof:
            for i in range(seg):
                a = 2 * math.pi * i / seg; c, s = math.cos(a) * r, math.sin(a) * r
                v.append(dict(y=(x + c, y + t, z + s), x=(x + t, y + c, z + s), z=(x + c, y + s, z + t))[axis])
        f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(m - 1) for i in range(seg)]
        if prof[0][1] > 1e-6: f.append(list(range(seg)))
        if prof[-1][1] > 1e-6: f.append([(m - 1) * seg + i for i in range(seg)][::-1])
        return self.add(v, f, mat, bev, **k)

    def cyl(self, y0, y1, r, mat='metal', x=0, z=0, r2=None, c=0.08, seg=22, **k):
        r2 = r if r2 is None else r2; c = min(c, r * 0.45, abs(y1 - y0) * 0.45); s = 1 if y1 > y0 else -1
        return self.rev([(y0, r - c), (y0 + c * s, r), (y1 - c * s, r2), (y1, r2 - c)], mat, x, z, 0, 'y', seg, **k)

    def pin(self, x0, x1, y, z, r, mat='steel', seg=14):
        c = min(0.05, r * 0.3); s = 1 if x1 > x0 else -1
        return self.rev([(x0, r - c), (x0 + c * s, r), (x1 - c * s, r), (x1, r - c)], mat, 0, z, y, 'x', seg)

    def tube(self, y0, y1, ro, ri, mat='metal', x=0, z=0, depth=3, seg=24):
        """barrel end that is actually hollow"""
        c = min(0.07, (ro - ri) * 0.4)
        self.rev([(y0, ro), (y1 - c, ro), (y1, ro - c), (y1, ri + c), (y1 - c, ri), (y1 - depth, ri)], mat, x, z, 0, 'y', seg)
        self.rev([(y1 - depth, 1e-7), (y1 - depth + 0.01, ri)], 'black', x, z, 0, 'y', seg)

    def loft(self, secs, mat='poly', seg=20, bev=0.0, p=2.6, cap=True, **k):
        """secs: (cx, cy, cz, half_x, half_l, tilt_deg) rings; ring plane spans x and the tilted (y,z) direction"""
        v = []
        for s in secs:
            cx, cy, cz, hx, hl, tl = s[:6]; pp = s[6] if len(s) > 6 else p; t = math.radians(tl); d = (math.cos(t), math.sin(t))
            for i in range(seg):
                a = 2 * math.pi * i / seg; c, q = math.cos(a), math.sin(a)
                X = hx * math.copysign(abs(c) ** (2 / pp), c); L = hl * math.copysign(abs(q) ** (2 / pp), q)
                v.append((cx + X, cy + L * d[0], cz + L * d[1]))
        m = len(secs)
        f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(m - 1) for i in range(seg)]
        if cap: f += [list(range(seg)), [(m - 1) * seg + i for i in range(seg)][::-1]]
        return self.add(v, f, mat, bev, smooth=50, **k)

    def sweep(self, path, r, mat='metal', seg=10, flat=1.0, closed=False, up=(1, 0, 0), smooth=60):
        """round/elliptic section along a 3-D path; r may be a list; flat scales the section along `up`"""
        P = [Vector(p) for p in path]; n = len(P); v = []
        for i, p in enumerate(P):
            a = P[i - 1] if (i > 0 or closed) else P[0]; b = P[(i + 1) % n] if (i < n - 1 or closed) else P[-1]
            t = (b - a).normalized(); u = Vector(up); s = t.cross(u).normalized(); u = s.cross(t).normalized()
            q = r[i] if hasattr(r, '__len__') else r; fl = flat[i] if hasattr(flat, '__len__') else flat
            for k in range(seg):
                w = 2 * math.pi * k / seg; v.append(p + u * (math.cos(w) * q * fl) + s * (math.sin(w) * q))
        f = [(j * seg + i, j * seg + (i + 1) % seg, ((j + 1) % n) * seg + (i + 1) % seg, ((j + 1) % n) * seg + i) for j in range(n if closed else n - 1) for i in range(seg)]
        if not closed: f += [list(range(seg)), [(n - 1) * seg + i for i in range(seg)][::-1]]
        return self.add(v, f, mat, 0, smooth=smooth)

    def rail(self, y0, y1, z, w=2.1, mat='metal'):
        self.ext([(-w / 2 + 0.35, z), (w / 2 - 0.35, z), (w / 2 - 0.35, z + 0.25), (w / 2, z + 0.5), (w / 2 - 0.22, z + 0.8), (-w / 2 + 0.22, z + 0.8), (-w / 2, z + 0.5), (-w / 2 + 0.35, z + 0.25)], y0, y1, mat, 0.03)
        body = self.last; n = int((y1 - y0) / 1.0)
        V, F = [], []
        for i in range(n):
            y = y0 + 0.55 + i * 1.0; o = len(V)
            for a in (-2, 2):
                for b in (y, y + 0.5):
                    for c in (z + 0.38, z + 2): V.append((a, b, c))
            F += [tuple(o + q for q in t) for t in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
        self.add(V, F, mat); self.cut(target=body)

    def screw(self, x, y, z, r=0.28, mat='steel'):
        s = 1 if x > 0 else -1
        self.pin(x - 0.1 * s, x + 0.07 * s, y, z, r, mat, 12)

    # ---- bake + emit
    def bake(self):
        dg = bpy.context.evaluated_depsgraph_get(); out = {}
        for part, obs in self.parts.items():
            ms = []
            for ob in obs:
                if ob['bev'] > 0:
                    b = ob.modifiers.new('v', 'BEVEL'); b.width = ob['bev']; b.segments = ob['seg']; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(ob['ang']); b.use_clamp_overlap = True; b.harden_normals = False
                    if ob['edge'] != ob['mat']: b.material = 1
                    ob.data.materials.append(bpy.data.materials.new('a')); ob.data.materials.append(bpy.data.materials.new('e'))
                    w = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 70
            bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
            V, N, M, T = [], [], [], []; o = 0
            for ob in obs:
                me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
                if not len(me.polygons): print('empty', self.name, part); continue
                if ob['bev'] == 0:
                    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(ob['smooth']))
                me.calc_loop_triangles()
                nl = len(me.loops); vi = np.empty(nl, int); me.loops.foreach_get('vertex_index', vi)
                co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
                no = np.array([tuple(c.vector) for c in me.corner_normals])
                lt = np.array([tuple(t.loops) for t in me.loop_triangles]); mi = np.array([t.material_index for t in me.loop_triangles])
                key = np.round(np.hstack([co[vi], no * 0.5]), 3); mm = np.where(mi == 1, ob['edge'], ob['mat']) if ob['bev'] > 0 else np.full(len(lt), ob['mat'])
                u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
                V.append(co[vi][first]); N.append(no[first]); T.append(inv[lt] + o); M.append(mm); o += len(u)
            out[part] = [np.vstack(V) * 0.01, np.vstack(N), np.vstack(T), np.concatenate(M)]
        return dict(name=self.name, parts=out, piv=self.pivots, marks=self.marks, mats=self.mats)


def add_ao(kits, exe, tmp, dist=0.09, samples=256):
    import struct, subprocess
    with open(tmp + '.in', 'wb') as f:
        f.write(struct.pack('<i', len(kits)))
        for k in kits:
            ps = list(k['parts'].values()); V = np.vstack([p[0] for p in ps]); N = np.vstack([p[1] for p in ps]); o = 0; T = []
            for p in ps: T.append(p[2] + o); o += len(p[0])
            T = np.vstack(T); f.write(struct.pack('<iifi', len(V), len(T), dist, samples)); f.write(V.astype('<f4').tobytes()); f.write(N.astype('<f4').tobytes()); f.write(T.astype('<i4').tobytes())
    subprocess.run([exe, 'ao', tmp + '.in', tmp + '.out'], check=True); a = np.fromfile(tmp + '.out', '<f4'); o = 0
    for k in kits:
        for p in k['parts'].values(): n = len(p[0]); p.append(np.clip(a[o:o + n], 0.05, 1) ** 1.25); o += n


def emit(kits, path):
    G = GLB(); mid = {}
    c = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)   # blender -> gltf axes

    def mat(n):
        if n not in mid:
            col, r, m = MATS[n]; k = dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[*col, 1.0], roughnessFactor=r, metallicFactor=m))
            if n == 'dot': k['emissiveFactor'] = [1, 0.05, 0.02]
            mid[n] = G.material(**k)
        return mid[n]
    tot = 0; roots = []
    for k in kits:
        ch = []; body = None; t0 = 0
        for pn, (V, N, T, M, ao) in k['parts'].items():
            pv = np.array(k['piv'][pn], float) * 0.01; prims = []
            for m in np.unique(M):
                t = T[M == m]; u, inv = np.unique(t.ravel(), return_inverse=True); t0 += len(t)
                a = np.round(np.clip(ao[u], 0, 1) * 255).astype(np.uint8); col = np.stack([a, a, a, np.full_like(a, 255)], 1)
                prims.append(dict(attributes=dict(POSITION=G.acc(c(V[u] - pv).astype(np.float32), 'VEC3', mm=True), NORMAL=G.acc(c(N[u]).astype(np.float32), 'VEC3'), COLOR_0=G.acc(col, 'VEC4', norm=True)),
                                  indices=G.acc(inv.astype(np.uint16 if len(u) < 65536 else np.uint32), 'SCALAR', 34963), material=mat(k['mats'][m])))
            ch.append(G.node(name=pn, mesh=G.mesh(prims, k['name'] + '_' + pn), translation=[float(x) for x in c(pv)]))
        for n, p in k['marks'].items(): ch.append(G.node(name='@' + n, translation=[float(x) for x in c(np.array(p, float) * 0.01)]))
        roots.append(G.node(name=k['name'], children=ch)); tot += t0; print(f"  {k['name']}: {t0} tris")
    G.j['scenes'][0]['nodes'] = roots; G.save(path); print(path, tot, 'tris', os.path.getsize(path) // 1024, 'KB')
