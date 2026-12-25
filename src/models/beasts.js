// 괴수: 이무기/흑룡(척추 변형 몸통), 물귀신, 해파리
import * as THREE from '../../vendor/three.module.min.js';
import { Geo, Sculpt, PAT, COL, dragonHead, sheet } from './parts.js';
import { toonMesh } from '../gfx/toon.js';
import { lin } from '../gfx/shared.js';
import { lerp, clamp, smooth, noise1 } from '../core/math.js';

const NS = 56; // 척추 표본 수

function bodyGeo({ rad, len, skin, belly, fin, finH = 0.5, scale = 1.1, rings = 110, seg = 14 }) {
  const g = new Geo(); const id = []; const cs = lin(skin), cb = lin(belly);
  for (let k = 0; k <= rings; k++) {
    const t = k / rings, r = rad(t); const row = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 - Math.PI / 2, x = Math.cos(a), y = Math.sin(a); const bl = smooth(-0.55, -0.80, y);
      g.mt = [0, 0.35, 0, bl > 0.5 ? PAT.BELLY : PAT.SCALE]; const c = bl > 0.5 ? cb : cs.map((v) => v * (0.75 + 0.5 * smooth(-0.3, 1, y)));
      row.push(g.vert(x * r, y * r * 0.94, t, x, y, 0, bl > 0.5 ? (t * len) / (scale * 1.1) : (t * len) / scale, ((i / seg) * 6.28 * Math.max(...[0, 0.2, 0.4].map(rad))) / scale, c)); 
    } id.push(row);
  }
  for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { g.tri(id[k][i], id[k][i + 1], id[k + 1][i + 1]); g.tri(id[k][i], id[k + 1][i + 1], id[k + 1][i]); }
  // 등지느러미
  const n = Math.floor(rings * 0.62), cf = lin(fin); g.mt = [0, 0, 0, 0];
  for (let k = 0; k < n; k++) { const t0 = 0.02 + (k / n) * 0.93, t1 = 0.02 + ((k + 0.95) / n) * 0.93, r0 = rad(t0), h = r0 * finH * (0.75 + 0.5 * Math.abs(Math.sin(k * 1.7))) + 0.12, w = r0 * 0.16; const tip = [0, r0 * 0.94 + h, t1 + 0.004];
    for (const s of [-1, 1]) { const a = g.vert(s * w, r0 * 0.86, t0, s, 0.2, 0, 0, 0, cf), b = g.vert(s * w, r0 * 0.86, t1, s, 0.2, 0, 1, 0, cf), c = g.vert(...tip, s * 0.6, 0.8, 0, 0.5, 1, cf.map((v) => v * 1.6)); if (s > 0) g.tri(a, c, b); else g.tri(a, b, c); } }
  return g;
}
function clawGeo(skin, claw) {
  const s = new Sculpt(); s.ink(skin, PAT.NONE).chain([[0, 0, 0], [0.9, -0.5, -0.5], [1.5, -1.5, 0.1], [1.7, -2.3, 0.5]], 0.62, 0.34, 0.2); for (const [x, z] of [[-0.45, 0.9], [0.1, 1.1], [0.6, 0.9], [0.1, -0.7]]) { s.ink(skin).cap(1.7, -2.4, 0.5, 1.7 + x, -2.75, 0.5 + z, 0.26, 0.18, 0.1); s.ink(claw, 0, 0, 0.6).cap(1.7 + x, -2.75, 0.5 + z, 1.7 + x * 1.35, -3.3, 0.5 + z * 1.35, 0.15, 0.02, 0.03); } const g = new Geo(); g.raw(s.mesh([-0.8, -3.5, -1.3, 2.9, 0.8, 2.3], 0.13)); return g.build();
}

// 모양은 종류와 크기마다 한 번만 짓고 돌려쓴다 (등장하는 순간 화면이 멎지 않게)
const SKINS = {
  dragon: { skin: '#40344c', belly: '#8e3a34', fin: '#cf4a22', mane: '#e0501f', horn: '#d9c48c', eye: '#ff6a2a', brow: '#8a2a1e' },
  young: { skin: '#3f7f6e', belly: '#d8b46a', fin: '#c9563a', mane: '#c9563a', horn: '#fff', eye: '#fff08a', brow: '#2b5f58' },
  imugi: { skin: '#2f6a80', belly: '#d9c08a', fin: '#d2572f', mane: '#c8472a', horn: '#fff', eye: '#fff08a', brow: '#24505e' },
};
const made = new Map();
const once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };
const headGeo = (kind) => once('h' + kind, () => {
  const P = SKINS[kind], dark = kind === 'dragon'; const D = dragonHead({ skin: P.skin, belly: P.belly, mane: P.mane, horn: P.horn, eye: P.eye, brow: P.brow, hornless: !dark, neck: false, dark, cell: kind === 'young' ? 0.14 : 0.10 });
  const hg = new Geo(); hg.at(0, -2.2, -0.9, 0, 0, 0, 1, () => { hg.raw(D.up); }); const W = D.whisker; const b0 = hg.p.length / 3; for (let i = 0; i < W.p.length; i += 3) hg.p.push(W.p[i], W.p[i + 1] - 2.2, W.p[i + 2] - 0.9); hg.n.push(...W.n); hg.c.push(...W.c); hg.uv.push(...W.uv); hg.m.push(...W.m.map((v, i) => (i % 4 === 2 ? 0.12 : v))); hg.i.push(...W.i.map((i) => i + b0));
  const jg = new Geo(); jg.raw(D.lo); for (let i = 0; i < jg.p.length; i += 3) { jg.p[i + 1] -= 1.75; jg.p[i + 2] -= 1.7; } return [hg.build(), jg.build()];
});
const trunkGeo = (kind, len, rad) => once(`b${kind},${len},${rad}`, () => {
  const P = SKINS[kind], rf = (t) => rad * (smooth(-0.02, 0.10, t) * 0.42 + 0.58) * Math.pow(1 - smooth(0.35, 1.02, t), 0.9) + 0.05;
  return bodyGeo({ rad: rf, len, skin: P.skin, belly: P.belly, fin: P.fin, finH: kind === 'dragon' ? 0.75 : 0.55, scale: rad * 0.42, rings: kind === 'young' ? 60 : 120, seg: kind === 'young' ? 10 : 16 }).build();
});
const legGeo = () => once('claw', () => clawGeo(SKINS.dragon.skin, '#e8dcb0'));
export function* forge(list) { for (const [kind, len, rad] of list) { trunkGeo(kind, len, rad); yield; headGeo(kind); if (kind === 'dragon') legGeo(); yield; } }

export class Serpent {
  constructor(scene, { len = 70, rad = 3, kind = 'imugi', headScale = 1.6 } = {}) {
    this.len = len; this.R = rad; this.kind = kind; this.hs = headScale;
    this.data = new Float32Array(NS * 4 * 4); this.tex = new THREE.DataTexture(this.data, NS, 4, THREE.RGBAFormat, THREE.FloatType); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter;
    const extra = { uSpine: { value: this.tex }, uSpN: { value: new THREE.Vector2(NS, len) } };
    this.body = toonMesh(trunkGeo(kind, len, rad), { defs: { SPINE: 1 }, extra }); this.u = this.body.u; const [hg, jg] = headGeo(kind); const fx = (m) => { m.material.uniforms.uFx = this.u.uFx; for (const c of m.children) c.material.uniforms.uFx = this.u.uFx; };
    this.head = new THREE.Group(); this.hm = toonMesh(hg); this.hm.u.uFx = this.u.uFx; this.hm.u.uTint = this.u.uTint; fx(this.hm); this.hm.material.uniforms.uTint = this.u.uTint;
    this.jaw = toonMesh(jg); this.jaw.position.set(0, -0.45, 0.8); fx(this.jaw); this.head.add(this.hm, this.jaw); this.head.scale.setScalar(headScale);
    this.legs = []; if (kind === 'dragon') for (const [t, s] of [[0.20, 1], [0.20, -1], [0.55, 1], [0.55, -1]]) { const m = toonMesh(legGeo()); fx(m); this.legs.push({ m, t, s }); }
    this.root = new THREE.Group(); this.root.add(this.body, this.head, ...this.legs.map((l) => l.m)); scene.add(this.root); this.scene = scene;
    this.hist = []; this.pts = Array.from({ length: NS }, () => new THREE.Vector3()); this.jawOpen = 0; this.step = len / (NS - 1) / 2; this.look = null; this.wig = 0; this.wigT = 0;
  }
  dispose() { this.scene.remove(this.root); this.root.traverse((o) => { if (o.material) o.material.dispose(); }); this.tex.dispose(); }
  // 머리 자취를 초기화: 뒤로 곧게 뻗은 몸
  reset(p, dir) { this.hist.length = 0; const n = Math.ceil(this.len / this.step) + 4; for (let i = 0; i < n; i++) this.hist.push([p.x - dir.x * i * this.step, p.y - dir.y * i * this.step, p.z - dir.z * i * this.step]); this.hp = p.clone(); this.solve(0); }
  // 머리를 p 로 옮기면 몸이 자취를 따라온다
  moveTo(p) {
    const h = this.hist[0]; let dx = p.x - h[0], dy = p.y - h[1], dz = p.z - h[2]; let d = Math.hypot(dx, dy, dz); let guard = 0;
    while (d >= this.step && guard++ < 60) { const k = this.step / d; const q = this.hist[0]; this.hist.unshift([q[0] + dx * k, q[1] + dy * k, q[2] + dz * k]); const m = this.hist[0]; dx = p.x - m[0]; dy = p.y - m[1]; dz = p.z - m[2]; d = Math.hypot(dx, dy, dz); }
    const mx = Math.ceil(this.len / this.step) + 4; if (this.hist.length > mx) this.hist.length = mx; this.hp.copy(p);
  }
  solve(dt) {
    this.wigT += dt; const H = this.hist, first = Math.hypot(this.hp.x - H[0][0], this.hp.y - H[0][1], this.hp.z - H[0][2]); const P = this.pts, sl = this.len / (NS - 1);
    for (let i = 0; i < NS; i++) { let s = i * sl - first; if (s <= 0) { const k = i * sl / Math.max(first, 1e-4); P[i].set(lerp(this.hp.x, H[0][0], k), lerp(this.hp.y, H[0][1], k), lerp(this.hp.z, H[0][2], k)); continue; } s /= this.step; const a = Math.min(H.length - 1, Math.floor(s)), b = Math.min(H.length - 1, a + 1), f = s - Math.floor(s); P[i].set(lerp(H[a][0], H[b][0], f), lerp(H[a][1], H[b][1], f), lerp(H[a][2], H[b][2], f)); }
    const T = this._t || (this._t = new THREE.Vector3()), S = this._s || (this._s = new THREE.Vector3()), B = this._b || (this._b = new THREE.Vector3()), D = this.data, W = NS * 4;
    // 매끄럽게
    for (let r = 0; r < 2; r++) for (let i = 1; i < NS - 1; i++) { P[i].x = P[i].x * 0.5 + (P[i - 1].x + P[i + 1].x) * 0.25; P[i].y = P[i].y * 0.5 + (P[i - 1].y + P[i + 1].y) * 0.25; P[i].z = P[i].z * 0.5 + (P[i - 1].z + P[i + 1].z) * 0.25; }
    for (let i = 0; i < NS; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(NS - 1, i + 1)]; T.subVectors(b, a).normalize(); S.set(0, 1, 0).cross(T); if (S.lengthSq() < 0.02) S.copy(this._ls || S.set(1, 0, 0)); S.normalize(); (this._ls || (this._ls = new THREE.Vector3())).copy(S); B.crossVectors(T, S).normalize();
      const t = i / (NS - 1), w = this.wig * Math.sin(t * 16 - this.wigT * 5) * t; const px = P[i].x + S.x * w, py = P[i].y + S.y * w, pz = P[i].z + S.z * w; const k = i * 4;
      D[k] = S.x; D[k + 1] = S.y; D[k + 2] = S.z; D[k + 3] = 1; D[W + k] = B.x; D[W + k + 1] = B.y; D[W + k + 2] = B.z; D[W + k + 3] = 1; D[2 * W + k] = T.x; D[2 * W + k + 1] = T.y; D[2 * W + k + 2] = T.z; D[3 * W + k] = px; D[3 * W + k + 1] = py; D[3 * W + k + 2] = pz; D[3 * W + k + 3] = 1;
    }
    this.tex.needsUpdate = true;
    const f = this._f || (this._f = new THREE.Vector3()); f.subVectors(P[0], P[2]).normalize(); if (this.look) { const l = this._l || (this._l = new THREE.Vector3()); l.subVectors(this.look, P[0]).normalize(); if (l.dot(f) > -0.35) f.lerp(l, 0.62).normalize(); } this.fwd = f;
    this.head.position.copy(P[0]).addScaledVector(f, this.R * 0.3); const m = this._m || (this._m = new THREE.Matrix4()); S.set(0, 1, 0).cross(f).normalize(); B.crossVectors(f, S); m.makeBasis(S, B, f); this.head.quaternion.setFromRotationMatrix(m); this.jaw.rotation.x = 0.05 + this.jawOpen * 0.72;
    for (const l of this.legs) { const i = Math.floor(l.t * (NS - 1)), k = i * 4; S.set(D[k], D[k + 1], D[k + 2]).multiplyScalar(-1); B.set(D[W + k], D[W + k + 1], D[W + k + 2]); T.set(D[2 * W + k], D[2 * W + k + 1], D[2 * W + k + 2]).multiplyScalar(-1); m.makeBasis(S, B, T); l.m.quaternion.setFromRotationMatrix(m); const sw = Math.sin(this.wigT * 2.4 + l.t * 9 + (l.s > 0 ? 0 : 1.4)) * 0.4; l.m.rotateX(sw + 0.4); l.m.position.copy(P[i]).addScaledVector(S, l.s * this.R * 0.75).addScaledVector(B, -this.R * 0.35); l.m.scale.set(l.s * this.R * 0.42, this.R * 0.42, this.R * 0.42); }
  }
  // 입 위치
  mouth(out) { return out.copy(this.head.position).addScaledVector(this.fwd, this.hs * 3.0); }
}

// 물귀신: 흠뻑 젖은 머리칼과 뻗은 팔
export function drowned() {
  const s = new Sculpt(); const skin = '#a9c4b8', hair = '#10141c'; s.ink(skin).ell(0, 0.0, 0, 0.75, 0.9, 0.5, 0.1).ell(0, 1.35, 0.25, 0.50, 0.60, 0.50, 0.15).cap(0, 0.7, 0.1, 0, 1.0, 0.18, 0.24, 0.24, 0.15);
  s.chain([[0.6, 0.45, 0.1], [0.95, 0.75, 0.8], [0.75, 1.25, 1.7], [0.62, 1.45, 2.3]], 0.26, 0.15, 0.12, true); for (const [x, y] of [[-0.16, 0.10], [0.0, 0.18], [0.16, 0.10], [0.24, -0.08]]) s.cap(0.62 + x * 0.4, 1.45, 2.3, 0.62 + x * 1.5, 1.45 + y * 1.3, 2.85, 0.08, 0.03, 0.05, true);
  s.ink('#0a0f12').ell(0.18, 1.42, 0.70, 0.12, 0.14, 0.12, 0.04, null, true, 1).ell(0, 1.10, 0.72, 0.13, 0.20, 0.14, 0.04, null, false, 1); s.ink(COL.ghost, 0, 1).ell(0.18, 1.42, 0.60, 0.07, 0.07, 0.06, 0.01, null, true);
  s.ink(hair).ell(0, 1.62, 0.08, 0.58, 0.52, 0.54, 0.05).chain([[0.40, 1.65, 0.35], [0.58, 1.0, 0.42], [0.55, 0.2, 0.50], [0.62, -0.5, 0.45]], 0.24, 0.10, 0.1, true).chain([[0, 1.7, -0.3], [0, 0.8, -0.55], [0, -0.3, -0.6]], 0.45, 0.35, 0.15).chain([[0.12, 1.95, 0.45], [0.10, 1.65, 0.75]], 0.16, 0.05, 0.08, true);
  const g = new Geo(); g.raw(s.mesh([-1.6, -1.0, -1.2, 1.6, 2.4, 3.0], 0.135)); return g.build();
}
// 독해파리: 떠다니는 기뢰
export function jelly() {
  const g = new Geo(); g.ink('#b04ae0', 0, 0.42).sphere(1.35, 0, 0.2, 0, 1, 0.85, 1, 14, 8, 0.42, 1); g.ink('#ff9af0', 0, 0.9).sphere(0.62, 0, 0.45, 0, 1, 0.9, 1, 9, 6); g.ink('#d68cff', 0, 0.55); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; g.sphere(0.20, Math.sin(a) * 1.24, 0.0, Math.cos(a) * 1.24, 1, 0.8, 1, 6, 4); }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + 0.3; g.ink('#8a3ac0', 0, 0.35, 0, 0.12); g.tube([[Math.sin(a) * 0.9, 0.0, Math.cos(a) * 0.9], [Math.sin(a) * 1.3, -0.5, Math.cos(a) * 1.3], [Math.sin(a) * 1.7, -0.9, Math.cos(a) * 1.7]], (t) => 0.12 * (1 - t) + 0.02, 4); } return g.build();
}
