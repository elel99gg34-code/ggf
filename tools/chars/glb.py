"""tiny GLB writer"""
import json, struct
import numpy as np


class GLB:
    def __init__(self):
        self.j = dict(asset=dict(version='2.0', generator='matsu-tools'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[],
                      accessors=[], bufferViews=[], buffers=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
        self.b = bytearray()

    def view(self, data, target=None):
        while len(self.b) % 4: self.b.append(0)
        v = dict(buffer=0, byteOffset=len(self.b), byteLength=len(data))
        if target: v['target'] = target
        self.b += data
        self.j['bufferViews'].append(v)
        return len(self.j['bufferViews']) - 1

    def acc(self, a, typ, target=34962, norm=False, mm=False):
        a = np.ascontiguousarray(a)
        ct = {'float32': 5126, 'uint16': 5123, 'uint8': 5121, 'uint32': 5125, 'int16': 5122, 'int8': 5120}[a.dtype.name]
        d = a.tobytes()
        o = dict(bufferView=self.view(d, target), componentType=ct, count=len(a), type=typ)
        if norm: o['normalized'] = True
        if mm:
            o['min'] = [float(x) for x in a.min(0)]; o['max'] = [float(x) for x in a.max(0)]
        self.j['accessors'].append(o)
        return len(self.j['accessors']) - 1

    def image(self, data, mime):
        self.j['images'].append(dict(bufferView=self.view(data), mimeType=mime))
        k = len(self.j['images']) - 1
        if mime == 'image/webp':
            self.j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=k))))
            for e in ('extensionsUsed', 'extensionsRequired'):
                self.j.setdefault(e, [])
                if 'EXT_texture_webp' not in self.j[e]: self.j[e].append('EXT_texture_webp')
        else:
            self.j['textures'].append(dict(sampler=0, source=k))
        return len(self.j['textures']) - 1

    def material(self, **kw):
        self.j['materials'].append(kw); return len(self.j['materials']) - 1

    def node(self, **kw):
        self.j['nodes'].append(kw); return len(self.j['nodes']) - 1

    def mesh(self, prims, name):
        self.j['meshes'].append(dict(primitives=prims, name=name)); return len(self.j['meshes']) - 1

    def save(self, path):
        while len(self.b) % 4: self.b.append(0)
        self.j['buffers'] = [dict(byteLength=len(self.b))]
        for k in ('images', 'textures', 'materials'):
            if not self.j[k]: del self.j[k]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.b)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack('<II', len(self.b), 0x004E4942)); f.write(self.b)
