// 절차적 모델링 도구: 상자/원통/로프트/관 + SDF 조각(서피스 넷)
import * as THREE from '../../vendor/three.module.min.js';
import { lin } from '../gfx/shared.js';

// 무늬 번호 (toon.js 셰이더와 일치)
export const PAT = { NONE: 0, WOOD: 1, HEX: 2, SCALE: 3, CLOTH: 4, IRON: 5, DAN: 6, TILE: 7, ROCK: 8, LEAF: 9, BONE: 10, ROPE: 11, SAIL: 12, BELLY: 13 };

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
export const mtx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.set(s, s, s);
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s);
};

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.uv = []; this.m = []; this.i = [];
    this.M = new THREE.Matrix4(); this.st = [];
    this.col = [1, 1, 1]; this.mt = [0, 0, 0, 0];
  }
  // 재질 지정: 색(hex), 무늬, 발광, 금속성, 흔들림
  ink(hex, pat = 0, emi = 0, spec = 0, sway = 0) { this.col = Array.isArray(hex) ? hex : lin(hex); this.mt = [emi, spec, sway, pat]; return this; }
  at(x, y, z, rx, ry, rz, s, fn) { this.st.push(this.M.clone()); this.M.multiply(mtx(x, y, z, rx, ry, rz, s)); fn(this); this.M.copy(this.st.pop()); return this; }
  // 좌우 대칭
  mirror(fn) {
    fn(this, 1);
    this.st.push(this.M.clone()); this.M.multiply(_m.makeScale(-1, 1, 1)); this._flip = !this._flip; fn(this, -1); this._flip = !this._flip; this.M.copy(this.st.pop()); return this;
  }
  vert(x, y, z, nx, ny, nz, u, v, col = this.col, mt = this.mt) {
    _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).transformDirection(this.M);
    const k = this.p.length / 3; this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(u, v);
    this.c.push(col[0], col[1], col[2]); this.m.push(mt[0], mt[1], mt[2], mt[3]); return k;
  }
  tri(a, b, c) { if (this._flip) this.i.push(a, c, b); else this.i.push(a, b, c); }
  // 평면 사각형 (반시계 = 바깥)
  quad(a, b, c, d, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; let l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = wy * vz - wz * vy; ny = wz * vx - wx * vz; nz = wx * vy - wy * vx; l = Math.hypot(nx, ny, nz) || 1; }
    nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz); uv = uv || [0, 0, w, 0, w, h, 0, h];
    const i0 = this.vert(...a, nx, ny, nz, uv[0], uv[1]), i1 = this.vert(...b, nx, ny, nz, uv[2], uv[3]), i2 = this.vert(...c, nx, ny, nz, uv[4], uv[5]), i3 = this.vert(...d, nx, ny, nz, uv[6], uv[7]);
    this.tri(i0, i1, i2); this.tri(i0, i2, i3); return this;
  }
  // 상자. t: 윗면 배율 [x,z]
  box(w, h, d, x = 0, y = 0, z = 0, t = [1, 1], shz = 0) {
    const a = w / 2, b = h / 2, c = d / 2, tx = a * t[0], tz = c * t[1];
    const B = [[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y - b, z + c], [x - a, y - b, z + c]];
    const T = [[x - tx, y + b, z - tz + shz], [x + tx, y + b, z - tz + shz], [x + tx, y + b, z + tz + shz], [x - tx, y + b, z + tz + shz]];
    const U = (l, k) => [0, 0, l, 0, l, k, 0, k];
    this.quad(B[3], B[2], T[2], T[3], U(w, h)); this.quad(B[1], B[0], T[0], T[1], U(w, h));
    this.quad(B[2], B[1], T[1], T[2], U(d, h)); this.quad(B[0], B[3], T[3], T[0], U(d, h));
    this.quad(T[3], T[2], T[1], T[0], [0, 0, 0, w, d, w, d, 0]); this.quad(B[0], B[1], B[2], B[3], [0, 0, 0, w, d, w, d, 0]);
    return this;
  }
  // y축 원통/원뿔 (밑면 y=0)
  cyl(r0, r1, h, seg = 10, x = 0, y = 0, z = 0, cap = true, sq = 1) {
    const sl = (r0 - r1) / h, nl = Math.hypot(1, sl); let a0 = -1, b0 = -1;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      const p = this.vert(x + s * r0, y, z + c * r0 * sq, s / nl, sl / nl, c / nl, (i / seg) * r0 * 6.28, 0), q = this.vert(x + s * r1, y + h, z + c * r1 * sq, s / nl, sl / nl, c / nl, (i / seg) * r0 * 6.28, h);
      if (i) { this.tri(a0, p, q); if (r1 > 1e-4) this.tri(a0, q, b0); } a0 = p; b0 = q;
    }
    if (cap) for (const [r, yy, ny] of [[r0, y, -1], [r1, y + h, 1]]) if (r > 1e-3) {
      const k = this.vert(x, yy, z, 0, ny, 0, 0, 0); let pr = -1;
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); const p = this.vert(x + s * r, yy, z + c * r * sq, 0, ny, 0, s * r, c * r); if (i) (ny > 0 ? this.tri(k, pr, p) : this.tri(k, p, pr)); pr = p; }
    }
    return this;
  }
  sphere(r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, A = 12, B = 8, y0 = 0, y1 = 1) {
    const row = [];
    for (let j = 0; j <= B; j++) {
      const t = (y0 + (y1 - y0) * (j / B)) * Math.PI, yy = -Math.cos(t), rr = Math.sin(t); const l = [];
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * Math.PI * 2, s = Math.sin(a) * rr, c = Math.cos(a) * rr; const nx = s / sx, ny = yy / sy, nz = c / sz, nl = Math.hypot(nx, ny, nz) || 1;
        l.push(this.vert(x + s * r * sx, y + yy * r * sy, z + c * r * sz, nx / nl, ny / nl, nz / nl, (i / A) * r * 6.28, (j / B) * r * 3.14));
      }
      row.push(l);
    }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { this.tri(row[j][i], row[j][i + 1], row[j + 1][i + 1]); this.tri(row[j][i], row[j + 1][i + 1], row[j + 1][i]); }
    return this;
  }
  // 고리 목록을 이어 붙인다. rings[k] = [[x,y,z],...] 같은 개수. closed: 고리 닫힘
  loft(rings, { closed = true, caps = [true, true], hard = false, uo = 0, colf = null } = {}) {
    const n = rings[0].length, K = rings.length, W = closed ? n + 1 : n;
    const P = rings.map((r) => Array.from({ length: W }, (_, i) => r[i % n]));
    const ul = [uo]; for (let k = 1; k < K; k++) { let d = 0; for (let i = 0; i < n; i++) d += Math.hypot(rings[k][i][0] - rings[k - 1][i][0], rings[k][i][1] - rings[k - 1][i][1], rings[k][i][2] - rings[k - 1][i][2]); ul.push(ul[k - 1] + d / n); }
    const vl = P.map((r) => { const o = [0]; for (let i = 1; i < W; i++) o.push(o[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1], r[i][2] - r[i - 1][2])); return o; });
    if (hard) {
      for (let k = 0; k < K - 1; k++) for (let i = 0; i < W - 1; i++) {
        if (colf) colf(this, k, i);
        this.quad(P[k][i], P[k][i + 1], P[k + 1][i + 1], P[k + 1][i], [ul[k], vl[k][i], ul[k], vl[k][i + 1], ul[k + 1], vl[k + 1][i + 1], ul[k + 1], vl[k + 1][i]]);
      }
    } else {
      const id = [];
      for (let k = 0; k < K; k++) {
        const l = [];
        for (let i = 0; i < W; i++) {
          const a = P[Math.max(0, k - 1)][i], b = P[Math.min(K - 1, k + 1)][i]; const i0 = closed ? (i - 1 + n) % n : Math.max(0, i - 1), i1 = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
          const c = rings[k][i0], d = rings[k][i1]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
          let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const L = Math.hypot(nx, ny, nz) || 1;
          if (colf) colf(this, k, i); l.push(this.vert(...P[k][i], nx / L, ny / L, nz / L, ul[k], vl[k][i]));
        }
        id.push(l);
      }
      for (let k = 0; k < K - 1; k++) for (let i = 0; i < W - 1; i++) { this.tri(id[k][i], id[k][i + 1], id[k + 1][i + 1]); this.tri(id[k][i], id[k + 1][i + 1], id[k + 1][i]); }
    }
    for (const e of [0, 1]) if (caps[e]) {
      const r = e ? rings[K - 1] : rings[0]; const c = [0, 0, 0]; r.forEach((q) => { c[0] += q[0] / n; c[1] += q[1] / n; c[2] += q[2] / n; });
      for (let i = 0; i < (closed ? n : n - 1); i++) { const a = r[i], b = r[(i + 1) % n]; const t = e ? [c, a, b] : [c, b, a]; this._ft(...t); }
    }
    return this;
  }
  _ft(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    this.tri(this.vert(...a, nx, ny, nz, a[0], a[1]), this.vert(...b, nx, ny, nz, b[0], b[1]), this.vert(...c, nx, ny, nz, c[0], c[1]));
  }
  // 경로를 따라가는 관
  tube(path, rad, seg = 8, { caps = [true, true], sq = 1 } = {}) {
    const K = path.length, rings = []; let up = new THREE.Vector3(0, 1, 0);
    const T = new THREE.Vector3(), S = new THREE.Vector3(), B = new THREE.Vector3();
    for (let k = 0; k < K; k++) {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(K - 1, k + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (k === 0 && Math.abs(T.y) > 0.9) up.set(0, 0, 1);
      S.crossVectors(up, T); if (S.lengthSq() < 1e-6) S.set(1, 0, 0); S.normalize(); B.crossVectors(T, S).normalize(); up.copy(B);
      const r = typeof rad === 'function' ? rad(k / (K - 1)) : rad; const g = [];
      for (let i = 0; i < seg; i++) { const an = (i / seg) * Math.PI * 2, s = Math.cos(an) * r, c = Math.sin(an) * r * sq; g.push([path[k][0] + S.x * s + B.x * c, path[k][1] + S.y * s + B.y * c, path[k][2] + S.z * s + B.z * c]); }
      rings.push(g);
    }
    return this.loft(rings, { caps });
  }
  // 2D 다각형(xy)을 z로 밀어낸 판
  slab(pts, d, z = 0) {
    const n = pts.length, sh = THREE.ShapeUtils, v = pts.map((p) => new THREE.Vector2(p[0], p[1])); if (sh.area(v) < 0) { v.reverse(); pts = pts.slice().reverse(); }
    const f = sh.triangulateShape(v, []); const a = z + d / 2, b = z - d / 2;
    const F = pts.map((p) => this.vert(p[0], p[1], a, 0, 0, 1, p[0], p[1])), Bk = pts.map((p) => this.vert(p[0], p[1], b, 0, 0, -1, p[0], p[1]));
    for (const t of f) { this.tri(F[t[0]], F[t[1]], F[t[2]]); this.tri(Bk[t[0]], Bk[t[2]], Bk[t[1]]); }
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; this.quad([p[0], p[1], b], [q[0], q[1], b], [q[0], q[1], a], [p[0], p[1], a]); }
    return this;
  }
  // SDF 조각 결과를 붙인다
  raw(o) {
    const b = this.p.length / 3;
    for (let i = 0; i < o.p.length / 3; i++) this.vert(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2], o.n[i * 3], o.n[i * 3 + 1], o.n[i * 3 + 2], o.uv ? o.uv[i * 2] : o.p[i * 3 + 2], o.uv ? o.uv[i * 2 + 1] : o.p[i * 3 + 1], o.c ? [o.c[i * 3], o.c[i * 3 + 1], o.c[i * 3 + 2]] : this.col, o.m ? [o.m[i * 4], o.m[i * 4 + 1], o.m[i * 4 + 2], o.m[i * 4 + 3]] : this.mt);
    for (let i = 0; i < o.i.length; i += 3) this.tri(b + o.i[i], b + o.i[i + 1], b + o.i[i + 2]);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), N = this.p.length / 3; const f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
    // 외곽선용 매끈한 법선: 같은 자리의 꼭짓점 법선 평균
    const map = new Map(), sm = new Float32Array(N * 3), key = new Array(N);
    for (let i = 0; i < N; i++) { const k = Math.round(this.p[i * 3] * 400) + ',' + Math.round(this.p[i * 3 + 1] * 400) + ',' + Math.round(this.p[i * 3 + 2] * 400); key[i] = k; let a = map.get(k); if (!a) map.set(k, (a = [0, 0, 0])); a[0] += this.n[i * 3]; a[1] += this.n[i * 3 + 1]; a[2] += this.n[i * 3 + 2]; }
    for (let i = 0; i < N; i++) { const a = map.get(key[i]), l = Math.hypot(...a); if (l > 1e-3) { sm[i * 3] = a[0] / l; sm[i * 3 + 1] = a[1] / l; sm[i * 3 + 2] = a[2] / l; } else { sm[i * 3] = this.n[i * 3]; sm[i * 3 + 1] = this.n[i * 3 + 1]; sm[i * 3 + 2] = this.n[i * 3 + 2]; } }
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('aCol', f(this.c, 3)); g.setAttribute('aMat', f(this.m, 4)); g.setAttribute('aSm', new THREE.BufferAttribute(sm, 3));
    g.setIndex(N > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    g.computeBoundingSphere(); g.boundingSphere.radius *= 1.25; return g;
  }
}

// ------------------------------------------------------------------ SDF 조각
const rotInv = (r) => { if (!r) return null; const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')).transpose(); return m.elements; };
export class Sculpt {
  static K = 1; // 조각 눈금 배율: 화질이 낮으면 성기게
  constructor() { this.a = []; this.col = [1, 1, 1]; this.mt = [0, 0, 0, 0]; }
  ink(hex, pat = 0, emi = 0, spec = 0, sway = 0) { this.col = Array.isArray(hex) ? hex : lin(hex); this.mt = [emi, spec, sway, pat]; return this; }
  _add(o, k = 0.1, op = 0) { this.a.push({ ...o, k, op, c: this.col, m: this.mt }); return this; }
  // 타원체
  ell(x, y, z, rx, ry, rz, k, rot, mir = false, op = 0) { const o = { t: 0, x, y, z, rx, ry, rz, R: rotInv(rot), mir, br: Math.max(rx, ry, rz) }; return this._add(o, k, op); }
  // 둥근 원뿔 막대
  cap(ax, ay, az, bx, by, bz, r1, r2, k, mir = false, op = 0) { return this._add({ t: 1, ax, ay, az, ux: bx - ax, uy: by - ay, uz: bz - az, r1, r2: r2 ?? r1, x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, mir, br: Math.hypot(bx - ax, by - ay, bz - az) / 2 + Math.max(r1, r2 ?? r1) }, k, op); }
  // 둥근 상자
  box(x, y, z, hx, hy, hz, r, k, rot, mir = false, op = 0) { return this._add({ t: 2, x, y, z, hx: hx - r, hy: hy - r, hz: hz - r, r, R: rotInv(rot), mir, br: Math.hypot(hx, hy, hz) }, k, op); }
  // 연속 막대 (뿔, 수염)
  chain(pts, r0, r1, k, mir = false, op = 0) { const n = pts.length - 1; for (let i = 0; i < n; i++) this.cap(...pts[i], ...pts[i + 1], r0 + (r1 - r0) * (i / n), r0 + (r1 - r0) * ((i + 1) / n), k, mir, op); return this; }
  _d(o, x, y, z) {
    if (o.mir) x = Math.abs(x);
    if (o.t === 1) {
      const px = x - o.ax, py = y - o.ay, pz = z - o.az, L = o.ux * o.ux + o.uy * o.uy + o.uz * o.uz; let h = (px * o.ux + py * o.uy + pz * o.uz) / L; h = h < 0 ? 0 : h > 1 ? 1 : h;
      return Math.hypot(px - o.ux * h, py - o.uy * h, pz - o.uz * h) - (o.r1 + (o.r2 - o.r1) * h);
    }
    let px = x - o.x, py = y - o.y, pz = z - o.z; const e = o.R; if (e) { const a = e[0] * px + e[4] * py + e[8] * pz, b = e[1] * px + e[5] * py + e[9] * pz, c = e[2] * px + e[6] * py + e[10] * pz; px = a; py = b; pz = c; }
    if (o.t === 0) { const a = px / o.rx, b = py / o.ry, c = pz / o.rz, k0 = Math.sqrt(a * a + b * b + c * c); const a1 = a / o.rx, b1 = b / o.ry, c1 = c / o.rz, k1 = Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1); return k1 < 1e-6 ? -Math.min(o.rx, o.ry, o.rz) : (k0 * (k0 - 1)) / k1; }
    const qx = Math.abs(px) - o.hx, qy = Math.abs(py) - o.hy, qz = Math.abs(pz) - o.hz; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - o.r;
  }
  dist(x, y, z) {
    let d = 1e3;
    for (const o of this.a) {
      const ax = o.mir ? Math.abs(x) : x; const lb = Math.hypot(ax - o.x, y - o.y, z - o.z) - o.br; if (o.op === 0 ? lb > d + o.k : lb > o.k + 0.3) continue;
      const e = this._d(o, x, y, z), k = o.k;
      if (o.op === 0) { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } else { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
    }
    return d;
  }
  shade(x, y, z) {
    let d = 1e3, c = [1, 1, 1], m = [0, 0, 0, 0];
    for (const o of this.a) {
      const e = this._d(o, x, y, z), k = Math.max(o.k * 0.35, 0.012);
      if (o.op === 0) { const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (d - e)) / k)); if (h > 0) { c = [c[0] + (o.c[0] - c[0]) * h, c[1] + (o.c[1] - c[1]) * h, c[2] + (o.c[2] - c[2]) * h]; if (h > 0.5) m = o.m; } d = Math.min(d, e); }
      else if (-e > d - 0.02) { const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (-e - d)) / k)); c = [c[0] + (o.c[0] - c[0]) * h, c[1] + (o.c[1] - c[1]) * h, c[2] + (o.c[2] - c[2]) * h]; if (h > 0.5) m = o.m; d = Math.max(d, -e); }
    }
    return [c, m];
  }
  // 서피스 넷 추출. B: [x0,y0,z0,x1,y1,z1], cell: 격자 크기
  mesh(B, cell, noise = null) {
    cell *= Sculpt.K;
    const nx = Math.ceil((B[3] - B[0]) / cell) + 1, ny = Math.ceil((B[4] - B[1]) / cell) + 1, nz = Math.ceil((B[5] - B[2]) / cell) + 1; const F = new Float32Array(nx * ny * nz); const df = noise ? (x, y, z) => this.dist(x, y, z) + noise(x, y, z) : (x, y, z) => this.dist(x, y, z);
    let k = 0; const sk = cell * 1.8;
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { let skip = 0; for (let x = 0; x < nx; x++, k++) { if (skip > 0) { F[k] = F[k - 1]; skip--; continue; } const d = df(B[0] + x * cell, B[1] + y * cell, B[2] + z * cell); F[k] = d; if (Math.abs(d) > sk * 3) skip = Math.floor(Math.abs(d) / cell * 0.5) - 1; } }
    const id = new Int32Array(nx * ny * nz).fill(-1), p = [], I = []; const sy = nx, sz = nx * ny; const g = new Float32Array(8);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const o = x + y * sy + z * sz; let mask = 0; for (let c = 0; c < 8; c++) { const v = F[o + (c & 1) + ((c >> 1) & 1) * sy + (c >> 2) * sz]; g[c] = v; if (v < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue; let sx = 0, syy = 0, szz = 0, n = 0;
      for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) if (!(c & b)) { const e = c | b; const a0 = g[c], a1 = g[e]; if (a0 < 0 !== a1 < 0) { const t = a0 / (a0 - a1); sx += (c & 1) + (b === 1 ? t : 0); syy += ((c >> 1) & 1) + (b === 2 ? t : 0); szz += (c >> 2) + (b === 4 ? t : 0); n++; } }
      id[o] = p.length / 3; p.push(B[0] + (x + sx / n) * cell, B[1] + (y + syy / n) * cell, B[2] + (z + szz / n) * cell);
    }
    const q = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const o = x + y * sy + z * sz, s = F[o] < 0;
      if (s !== F[o + 1] < 0) q(id[o - sy - sz], id[o - sz], id[o], id[o - sy], s);
      if (s !== F[o + sy] < 0) q(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], s);
      if (s !== F[o + sz] < 0) q(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], s);
    }
    const N = p.length / 3, n = new Float32Array(N * 3), c = new Float32Array(N * 3), m = new Float32Array(N * 4), e = cell * 0.35;
    for (let i = 0; i < N; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let a = df(x + e, y, z) - df(x - e, y, z), b = df(x, y + e, z) - df(x, y - e, z), d = df(x, y, z + e) - df(x, y, z - e); const l = Math.hypot(a, b, d) || 1; n[i * 3] = a / l; n[i * 3 + 1] = b / l; n[i * 3 + 2] = d / l;
      const [cc, mm] = this.shade(x, y, z); c.set(cc, i * 3); m.set(mm, i * 4);
    }
    return { p, n, c, m, i: I };
  }
}
