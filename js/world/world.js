// Loads a baked map: geometry, lightmaps, probes, collision, water, reflections.
import { asset, loadBin } from '../core/files.js'; import * as THREE from 'three'; import { MeshBVH } from '../../vendor/three/three-mesh-bvh.js';
import { Builder, pack, lmuv, colliderTris, rng, xp, xd } from './builder.js'; import { parseKit } from '../core/glb.js'; import { worldMaterial, propMaterial, waterMaterial, shaftMaterial, G } from '../gfx/materials.js'; import { drawSign } from '../gfx/signs.js';
export { asset };
const tl = new THREE.TextureLoader(), cache = new Map(); let kitP, avgP;
export const loadTex = (p, srgb, rep) => { const k = p; if (!cache.has(k)) cache.set(k, new Promise((ok, no) => tl.load(asset(p), t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, no))); return cache.get(k); };
export const loadKit = p => loadBin(p).then(parseKit);

export class World {
  static async load(id, renderer, onStep = () => { }) {
    const [mod, meta, lm, dir, bin, kit] = await Promise.all([import(`./maps/${id}.js`), fetch(asset(`assets/maps/${id}.json`)).then(r => r.json()), loadTex(`assets/maps/${id}_lm.webp`), loadTex(`assets/maps/${id}_dir.webp`), loadBin(`assets/maps/${id}.bin`), (kitP ||= loadKit('assets/props.glb'))]); onStep(.4);
    const w = new World(); w.def = mod.default; w.meta = meta; await w.build(lm, dir, bin, kit, renderer, onStep); return w;
  }
  async build(lm, dir, bin, kit, renderer, onStep) {
    const def = this.def, meta = this.meta, b = this.b = new Builder(def); def.build(b); const hb = Uint8Array.from(atob(meta.hidden), c => c.charCodeAt(0)), hidden = b.patches.map((_, i) => hb[i >> 3] >> (i & 7) & 1); if (b.patches.length !== meta.n) console.warn('map changed since bake', b.patches.length, meta.n);
    pack(b.patches, hidden, meta.dens, meta.size); const vs = meta.size / meta.h, scene = this.scene = new THREE.Group(); for (const t of [lm, dir]) { t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; t.needsUpdate = true; }
    G.uDir.value = dir; G.uLmRange.value = meta.range; const by = new Map(); b.patches.forEach((p, i) => { if (hidden[i]) return; const k = p.sign != null ? p.mat + '#' + p.sign : p.mat; if (!by.has(k)) by.set(k, []); by.get(k).push(p); });
    const names = new Set([...by.keys()].map(k => def.mats[k.split('#')[0]].tex).filter(Boolean)), tex = {}; await Promise.all([...names].map(async n => { const [c, nn] = await Promise.all([loadTex(`assets/tex/${n}_c.webp`, true, true), loadTex(`assets/tex/${n}_n.webp`, false, true)]); tex[n] = { c, n: nn }; })); onStep(.7);
    const rand = rng(77); this.glows = []; lm.channel = 1; this.mats = [];
    for (const [k, ps] of by) {
      let nv = 0, ni = 0; for (const p of ps) { nv += (p.nu + 1) * (p.nv + 1); ni += p.nu * p.nv * 6; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), L = new Float32Array(nv * 2), I = new Uint32Array(ni); let v = 0, q = 0;
      for (const p of ps) { P.set(p.p, v * 3); N.set(p.n, v * 3); U.set(p.uv, v * 2); for (let j = 0; j <= p.nv; j++) for (let i = 0; i <= p.nu; i++) { const [a, c] = lmuv(p, i, j, meta.size), o = (v + j * (p.nu + 1) + i) * 2; L[o] = a; L[o + 1] = c * vs; } for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) { const a = v + j * (p.nu + 1) + i, c = a + p.nu + 1; I[q++] = a; I[q++] = a + 1; I[q++] = c; I[q++] = a + 1; I[q++] = c + 1; I[q++] = c; } v += (p.nu + 1) * (p.nv + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.BufferAttribute(L, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
      const [mk, si] = k.split('#'), md = def.mats[mk]; let m; if (si) { const s = b.signs[+si], t = drawSign(s, rand); m = worldMaterial(md, null, lm); m.map = t; m.color.set(s.glow ? 0x111111 : 0xffffff); if (s.glow) { m.emissive.set(0xffffff); m.emissiveMap = t; m.emissiveIntensity = s.ei || 2.2; this.glows.push({ m, s, base: m.emissiveIntensity, ph: rand() * 9 }); } m.customProgramCacheKey = () => 'sign' + (s.glow ? 1 : 0); } else m = worldMaterial(md, md.tex && tex[md.tex], lm);
      const o = new THREE.Mesh(g, m); o.castShadow = !md.emit && !si; m.shadowSide = THREE.DoubleSide; o.receiveShadow = true; o.matrixAutoUpdate = false; o.name = k; scene.add(o); this.mats.push(m);
    }
    this.dressing(b, kit, bin, scene); this.collision(b); this.waterMeshes = b.waters.map(q => { const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.d).rotateX(-Math.PI / 2), waterMaterial(q.kind)); m.position.set(...q.p); m.rotation.y = q.ry; m.renderOrder = 2; scene.add(m); return m; });
    const sd = new THREE.Vector3(...def.sun.dir).normalize(); this.sunDir = sd;
    for (const s of b.shafts) { const d = new THREE.Vector3(...s.dir).normalize().negate(), n = 5; for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5, x = s.p[0], z = s.p[2] + t * s.d * .86, y = s.p[1], w = s.w, l = s.len; for (const ax of [0, 1]) { const g = new THREE.BufferGeometry(), a = ax ? [0, 0, s.d / n * .5] : [w / 2, 0, 0]; const A = [x - a[0], y, z - a[2]], B = [x + a[0], y, z + a[2]], e = [d.x * l, d.y * l, d.z * l]; g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, A[0] + e[0], A[1] + e[1], A[2] + e[2], B[0] + e[0], B[1] + e[1], B[2] + e[2]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2]); const m = new THREE.Mesh(g, this.shaftMat ||= shaftMaterial([.085, .078, .066])); m.renderOrder = 3; scene.add(m); } } }
    if (b.wires.length) { const pts = []; for (const q of b.wires) { let p0; for (let i = 0; i <= 14; i++) { const t = i / 14, p = [0, 1, 2].map(k => q.a[k] + (q.b[k] - q.a[k]) * t); p[1] -= q.sag * 4 * t * (1 - t); if (p0) pts.push(...p0, ...p); p0 = p; } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x050506 }))); }
    this.G = G; if (def.extra) def.extra(this, THREE, scene); onStep(.9);
  }
  dressing(b, kit, bin, scene) {
    const pr = this.meta.probe, np = pr.nx * pr.ny * pr.nz, hf = new Uint16Array(bin, 0, np * 12); this.sh = new Float32Array(np * 12); for (let i = 0; i < hf.length; i++) this.sh[i] = THREE.DataUtils.fromHalfFloat(hf[i]); const lit = new Uint8Array(bin, np * 24); if (!b.props.length) return;
    let nv = 0, ni = 0; for (const q of b.props) for (const g of Object.values(kit[q.n].parts)) { nv += g.P.length / 3; ni += g.I.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 3), I = new Uint32Array(ni); let v = 0, k = 0;
    for (const q of b.props) for (const g of Object.values(kit[q.n].parts)) { const n = g.P.length / 3; for (let i = 0; i < n; i++) { const o = i * 3; P.set(xp(q.m, [(g.P[o] + g.at[0]) * q.s, (g.P[o + 1] + g.at[1]) * q.s, (g.P[o + 2] + g.at[2]) * q.s]), (v + i) * 3); N.set(xd(q.m, [g.N[o], g.N[o + 1], g.N[o + 2]]), (v + i) * 3); for (let j = 0; j < 3; j++) C[(v + i) * 3 + j] = g.C[o + j] * (q.tint ? q.tint[j] : 1) * (.35 + .65 * g.A[i]); } M.set(g.M, v * 3); for (let i = 0; i < g.I.length; i++) I[k + i] = g.I[i] + v; v += n; k += g.I.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 3)); g.setAttribute('aLit', new THREE.BufferAttribute(new Uint8Array(lit.slice(0, nv * 3)), 3, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, propMaterial()); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); this.mats.push(m.material);
  }
  collision(b) {
    const build = list => { const T = [], S = []; for (const c of list) { const t = colliderTris(c); for (const p of t) T.push(p[0], p[1], p[2]); for (let i = 0; i < t.length / 3; i++) S.push(c.surf); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); const bvh = new MeshBVH(g, { targetNodeSize: 6, maxLeafSize: 6, indirect: true }); return { g, bvh, S, P: g.attributes.position.array }; };
    this.body = build(b.cols); this.shot = build(b.cols.filter(c => !c.clip)); this.cols = b.cols; this.spawns = b.spawns; this.points = b.points;
  }
  /** first hit along a ray: {t, n:[x,y,z], surf} or null.  Bullets ignore clip volumes */
  ray(o, d, max = 200, body = false) {
    const s = body ? this.body : this.shot, r = World._r ||= new THREE.Ray(); r.origin.set(o.x, o.y, o.z); r.direction.set(d.x, d.y, d.z); const h = s.bvh.raycastFirst(r, THREE.DoubleSide, 0, max); if (!h) return null; const n = h.face.normal, k = n.x * d.x + n.y * d.y + n.z * d.z > 0 ? -1 : 1; return { t: h.distance, x: h.point.x, y: h.point.y, z: h.point.z, nx: n.x * k, ny: n.y * k, nz: n.z * k, surf: s.S[h.faceIndex] };
  }
  /** unobstructed line between two points? */
  clear(a, c) { const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, l = Math.hypot(dx, dy, dz); if (l < .01) return true; const r = World._r2 ||= new THREE.Ray(); r.origin.set(a.x, a.y, a.z); r.direction.set(dx / l, dy / l, dz / l); return !this.shot.bvh.raycastFirst(r, THREE.DoubleSide, 0, l - .02); }
  /** push a sphere out of the level; true if it touched */
  sphere(p, r) { let hit = false; const T = World._t ||= new THREE.Vector3(), B = World._b ||= new THREE.Box3(); B.min.set(p.x - r, p.y - r, p.z - r); B.max.set(p.x + r, p.y + r, p.z + r); this.shot.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(B), intersectsTriangle: t => { t.closestPointToPoint(p, T); const d = T.distanceTo(p); if (d < r && d > 1e-6) { T.subVectors(p, T).multiplyScalar(1 / d); t.getNormal(World._n ||= new THREE.Vector3()); p.addScaledVector(T, r - d); hit = true; } } }); return hit; }
  /** push an upright capsule (feet y0..y1 are the segment ends) out sideways and up */
  capsule(p, y0, y1, r, out) { const S = World._s ||= new THREE.Line3(), B = World._b2 ||= new THREE.Box3(), A = World._p1 ||= new THREE.Vector3(), C = World._p2 ||= new THREE.Vector3(); S.start.set(p.x, y0, p.z); S.end.set(p.x, y1, p.z); let n = 0; out.set(0, 0, 0); B.min.set(p.x - r, y0 - r, p.z - r); B.max.set(p.x + r, y1 + r, p.z + r); this.body.bvh.shapecast({ intersectsBounds: b => b.intersectsBox(B), intersectsTriangle: t => { const d = t.closestPointToSegment(S, A, C); if (d < r) { const k = r - d; C.sub(A); const l = C.length(); if (l < 1e-6) return; C.multiplyScalar(k / l); S.start.add(C); S.end.add(C); out.add(C); n++; } } }); p.x += out.x; p.z += out.z; return n; }
  /** ambient light at a point, written into an array of 4 Vector3 */
  probe(p, out) {
    const m = this.meta.probe, sx = Math.min(m.nx - 1.001, Math.max(0, (p.x - m.o[0]) / m.step)), sz = Math.min(m.nz - 1.001, Math.max(0, (p.z - m.o[1]) / m.step)); let k = 0; while (k < m.ny - 2 && p.y > m.y[k + 1]) k++; const fy = Math.min(1, Math.max(0, (p.y - m.y[k]) / (m.y[k + 1] - m.y[k]))), i = Math.floor(sx), j = Math.floor(sz), fx = sx - i, fz = sz - j, A = World._a ||= new Float32Array(12); A.fill(0);
    for (let c = 0; c < 8; c++) { const x = c & 1, y = c >> 1 & 1, z = c >> 2, w = (x ? fx : 1 - fx) * (y ? fy : 1 - fy) * (z ? fz : 1 - fz), o = (((k + y) * m.nz + j + z) * m.nx + i + x) * 12; for (let n = 0; n < 12; n++) A[n] += this.sh[o + n] * w; } for (let n = 0; n < 4; n++) out[n].set(A[n * 3], A[n * 3 + 1], A[n * 3 + 2]); return out;
  }
  dispose() { this.scene.traverse(o => { o.geometry?.dispose(); if (o.material) o.material.dispose(); }); this.env?.dispose(); this.cube?.dispose(); }
}
