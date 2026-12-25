// Map construction kit. Runs in the browser and in the bake tool, and must give identical output in both.
// A map is a list of "patches" (small parametric grids, each owning a rectangle of the lightmap),
// colliders, lamps, signs and prop instances.

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const V = { sub, add, mul, dot, len, nrm, cross };

const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];           // column-major 3x3 + translation
function compose(A, B) { const o = new Array(12); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2]; for (let r = 0; r < 3; r++) o[9 + r] = A[r] * B[9] + A[3 + r] * B[10] + A[6 + r] * B[11] + A[9 + r]; return o; }
export function trs(x, y, z, ry = 0, rx = 0, rz = 0) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  // Y * X * Z
  return [c * e + d * b * f, a * f, -d * e + c * b * f, -c * f + d * b * e, a * e, d * f + c * b * e, d * a, -b, c * a, x, y, z];
}
const xp = (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9], m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10], m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11]];
const xd = (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]];

export class Builder {
  constructor(def) { this.def = def; this.patches = []; this.cols = []; this.lamps = []; this.signs = []; this.props = []; this.waters = []; this.shafts = []; this.spawns = [[], []]; this.points = []; this.wires = []; this.m = I; this.stack = []; this.side = 0; this.rand = rng(def.seed || 1); this.mats = def.mats; }
  push(x, y, z, ry = 0, rx = 0, rz = 0) { this.stack.push(this.m); this.m = compose(this.m, trs(x, y, z, ry, rx, rz)); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry, fn) { this.push(x, y, z, ry); fn(this); this.pop(); }
  /** run once as-is and once turned 180 degrees: gives fair, rotationally symmetric arenas */
  both(fn) { this.side = 0; fn(this, 0); this.push(0, 0, 0, Math.PI); this.side = 1; fn(this, 1); this.side = 0; this.pop(); }

  // ---- patches
  patch(nu, nv, P, N, UV, mat, w, h, o = {}) {
    const m = this.m, n = (nu + 1) * (nv + 1), p = new Float32Array(n * 3), q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = xp(m, P[i]), b = xd(m, N[i]); p.set(a, i * 3); q.set(b, i * 3); }
    this.patches.push({ nu, nv, p, n: q, uv: Float32Array.from(UV.flat()), mat, w, h, tint: o.tint || null, dens: o.dens || 1, noShadow: !!o.noShadow, noBake: !!o.noBake, sign: o.sign });
  }
  quad(o, du, dv, mat, opt = {}) {
    const n = nrm(cross(du, dv)), U = nrm(du), W = nrm(dv), lu = len(du), lv = len(dv), T = opt.uv ? null : (this.mats[mat]?.tile || 1), ou = opt.uo ?? dot(o, U), ov = opt.vo ?? dot(o, W);
    const uv = opt.uv || [[ou / T, ov / T], [(ou + lu) / T, ov / T], [ou / T, (ov + lv) / T], [(ou + lu) / T, (ov + lv) / T]];
    const nn = opt.n || [n, n, n, n]; this.patch(1, 1, [o, add(o, du), add(o, dv), add(add(o, du), dv)], nn, uv, mat, lu, lv, opt);
  }
  /** x,z = centre, y = bottom. mat may be {side, top, bottom, n,s,e,w}. skip: string of 'news' + 't' 'b'. bev = rounded edge size */
  box(x, y, z, w, h, d, mat, o = {}) {
    const M = typeof mat === 'string' ? { side: mat } : mat, skip = o.skip || '', b = Math.min(o.bev || 0, w * .45, h * .45, d * .45);
    this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); const X = w / 2, Z = d / 2, g = k => M[k] || M.side, ox = (o.uo ?? x), oz = (o.uo ?? z), oy = o.vo ?? y;
    const f = (c, k, O, U, W, u0, v0) => { if (!skip.includes(c)) this.quad(O, U, W, g(k), { ...o, uo: u0, vo: v0 }); };
    f('s', 's', [-X + b, b, Z], [w - 2 * b, 0, 0], [0, h - 2 * b, 0], ox - X + b, oy + b);
    f('n', 'n', [X - b, b, -Z], [-(w - 2 * b), 0, 0], [0, h - 2 * b, 0], -ox - X + b, oy + b);
    f('e', 'e', [X, b, Z - b], [0, 0, -(d - 2 * b)], [0, h - 2 * b, 0], -oz - Z + b, oy + b);
    f('w', 'w', [-X, b, -Z + b], [0, 0, d - 2 * b], [0, h - 2 * b, 0], oz - Z + b, oy + b);
    f('t', 'top', [-X + b, h, Z - b], [w - 2 * b, 0, 0], [0, 0, -(d - 2 * b)], ox - X + b, -oz - Z + b);
    f('b', 'bottom', [-X + b, 0, -Z + b], [w - 2 * b, 0, 0], [0, 0, d - 2 * b], ox - X + b, oz - Z + b);
    if (b > 0) {
      const e = (O, U, W, n1, n2, k) => { const u = nrm(U), T = this.mats[g(k)].tile || 1, lu = len(U) / T, lv = len(W) / T; this.patch(1, 1, [O, add(O, U), add(O, W), add(add(O, U), W)], k === 'v' ? [n1, n2, n1, n2] : [n1, n1, n2, n2], [[0, 0], [lu, 0], [0, lv], [lu, lv]], g(k), len(U), len(W), o); };
      const N = { e: [1, 0, 0], w: [-1, 0, 0], s: [0, 0, 1], n: [0, 0, -1], t: [0, 1, 0], b: [0, -1, 0] }, H = h - 2 * b, Wd = w - 2 * b, D = d - 2 * b, has = (a, c) => !skip.includes(a) && !skip.includes(c);
      if (has('s', 'e')) e([X - b, b, Z], [b, 0, -b], [0, H, 0], N.s, N.e, 'v');
      if (has('e', 'n')) e([X, b, -Z + b], [-b, 0, -b], [0, H, 0], N.e, N.n, 'v');
      if (has('n', 'w')) e([-X + b, b, -Z], [-b, 0, b], [0, H, 0], N.n, N.w, 'v');
      if (has('w', 's')) e([-X, b, Z - b], [b, 0, b], [0, H, 0], N.w, N.s, 'v');
      if (has('t', 's')) e([-X + b, h - b, Z], [Wd, 0, 0], [0, b, -b], N.s, N.t, 'top');
      if (has('t', 'n')) e([X - b, h - b, -Z], [-Wd, 0, 0], [0, b, b], N.n, N.t, 'top');
      if (has('t', 'e')) e([X, h - b, Z - b], [0, 0, -D], [-b, b, 0], N.e, N.t, 'top');
      if (has('t', 'w')) e([-X, h - b, -Z + b], [0, 0, D], [b, b, 0], N.w, N.t, 'top');
    }
    if (o.col !== false) this.cols.push({ t: 'box', m: compose(this.m, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, h / 2, 0]), h: [X, h / 2, Z], surf: o.surf || this.mats[M.top || M.side]?.surf || 'concrete', clip: !!o.clip });
    this.pop();
  }
  /** collider only. clip = blocks bodies but not bullets */
  solid(x, y, z, w, h, d, o = {}) { this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); this.cols.push({ t: 'box', m: compose(this.m, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, h / 2, 0]), h: [w / 2, h / 2, d / 2], surf: o.surf || 'concrete', clip: !!o.clip, nonav: !!o.nonav }); this.pop(); }
  clip(x, y, z, w, h, d, o = {}) { this.solid(x, y, z, w, h, d, { ...o, clip: true }); }
  /** surface of revolution around local Y. prof = [[r,y],...] bottom to top */
  rev(x, y, z, prof, mat, o = {}) {
    const S = o.seg || 16, m = prof.length, T = this.mats[mat]?.tile || 1, P = [], N = [], U = []; let L = 0, mr = 0; for (const [r] of prof) mr = Math.max(mr, r); const acc = prof.map((p, i) => i ? (L += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1])) : 0);
    this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0);
    const ns = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(m - 1, i + 1)]; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
    for (let j = 0; j < m; j++) for (let i = 0; i <= S; i++) { const a = -i / S * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push([c * prof[j][0], prof[j][1], s * prof[j][0]]); N.push([c * ns[j][0], ns[j][1], s * ns[j][0]]); U.push([Math.round(mr * 6.2832 / T) * i / S || mr * 6.2832 / T * i / S, acc[j] / T]); }
    if (o.flat) for (let j = 1; j < m; j++) { const a = (j - 1) * (S + 1), q = P.slice(a, a + 2 * (S + 1)), d = nrm([prof[j][1] - prof[j - 1][1], -(prof[j][0] - prof[j - 1][0]), 0]), nn = []; for (let k = 0; k < 2; k++) for (let i = 0; i <= S; i++) { const g = -i / S * Math.PI * 2; nn.push([Math.cos(g) * d[0], d[1], Math.sin(g) * d[0]]); } this.patch(S, 1, q, nn, U.slice(a, a + 2 * (S + 1)), mat, mr * 6.28, Math.max(.02, acc[j] - acc[j - 1]), o); }
    else this.patch(S, m - 1, P, N, U, mat, mr * 6.28, L, o);
    this.pop();
  }
  cyl(x, y, z, r, h, mat, o = {}) {
    const b = Math.min(o.bev ?? .02, r * .3, h * .3); this.rev(x, y, z, [[r, 0], [r, h - b]], mat, o); this.rev(x, y, z, [[r, h - b], [r - b, h]], o.top || mat, { ...o, seg: o.seg || 16 }); this.disc(x, y + h, z, r - b, o.top || mat, o);
    if (o.col !== false) this.colCyl(x, y, z, r, h, o);
  }
  disc(x, y, z, r, mat, o = {}) { const S = o.seg || 16, P = [], N = [], U = [], T = this.mats[mat]?.tile || 1; for (let j = 0; j < 2; j++) for (let i = 0; i <= S; i++) { const a = (o.down ? 1 : -1) * i / S * Math.PI * 2; P.push([x + Math.cos(a) * r * (1 - j), y, z + Math.sin(a) * r * (1 - j)]); N.push([0, o.down ? -1 : 1, 0]); U.push([Math.cos(a) * r * (1 - j) / T, Math.sin(a) * r * (1 - j) / T]); } this.patch(S, 1, P, N, U, mat, r * 4, r, o); }
  colCyl(x, y, z, r, h, o = {}) { this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); this.cols.push({ t: 'cyl', m: this.m, r, H: h, surf: o.surf || 'metal', clip: !!o.clip }); this.pop(); }
  /** round pipe along points */
  pipe(pts, r, mat, o = {}) {
    const S = o.seg || 8, T = this.mats[mat]?.tile || 1, P = [], N = [], U = []; let L = 0, up = [0, 1, 0];
    for (let j = 0; j < pts.length; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], t = nrm(sub(b, a)); if (Math.abs(dot(t, up)) > .95) up = [1, 0, 0]; const s = nrm(cross(t, up)), u = cross(s, t); if (j) L += len(sub(pts[j], pts[j - 1]));
      for (let i = 0; i <= S; i++) { const g = -i / S * Math.PI * 2, n = add(mul(s, Math.cos(g)), mul(u, Math.sin(g))); P.push(add(pts[j], mul(n, r))); N.push(n); U.push([i / S * Math.max(1, r * 6.28 / T), L / T]); }
    }
    this.patch(S, pts.length - 1, P, N, U, mat, r * 6.28, L, o);
  }
  /** straight wall from a to b (xz) with rectangular openings [{at,w,y,h}] ; at = distance of the opening's centre from a */
  wall(ax, az, bx, bz, y0, y1, th, mat, open = [], o = {}) {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax); this.push(ax, 0, az, ry); const H = y1 - y0; let x = 0; const seg = (x0, x1, a, b, skip = '') => { if (x1 - x0 > .001 && b - a > .001) this.box((x0 + x1) / 2, a, 0, x1 - x0, b - a, th, mat, { ...o, uo: undefined, skip: skip + (o.skip || '') }); };
    for (const q of [...open].sort((a, b) => a.at - b.at)) { const l = q.at - q.w / 2, r = q.at + q.w / 2, b = q.y ?? y0, t = b + q.h; seg(x, l, y0, y1); seg(l, r, y0, b, 'ew'); seg(l, r, t, y1, 'ew'); if (q.frame) this.frame(q.at, b, q.w, q.h, th + .06, q.frame, q.fw || .09, b > y0 + .01); x = r; }
    seg(x, L, y0, y1); this.pop();
  }
  frame(x, y, w, h, d, mat, t = .09, sill = false) { const o = { col: false, bev: .012 }; this.box(x - w / 2 + t / 2, y, 0, t, h, d, mat, o); this.box(x + w / 2 - t / 2, y, 0, t, h, d, mat, o); this.box(x, y + h - t, 0, w - 2 * t, t, d, mat, o); if (sill) this.box(x, y, 0, w, t, d + .06, mat, o); }
  /** stairs climbing along +x from (x,y,z); z is the centre line. The collider is a smooth ramp */
  stairs(x, y, z, w, rise, run, n, mat, o = {}) {
    const h = rise / n, d = run / n; for (let i = 0; i < n; i++) { this.quad([x + i * d, y + i * h, z - w / 2], [0, 0, w], [0, h, 0], mat.riser || mat, o); this.quad([x + i * d, y + (i + 1) * h, z + w / 2], [d, 0, 0], [0, 0, -w], mat.tread || mat, o); if (o.nose) this.box(x + i * d + .02, y + (i + 1) * h - .012, z, .05, .02, w, o.nose, { col: false }); }
    if (o.open) { this.box(x + run / 2, y + rise / 2 - .16, z - w / 2, Math.hypot(rise, run), .24, .05, o.open, { col: false, rz: Math.atan2(rise, run) }); this.box(x + run / 2, y + rise / 2 - .16, z + w / 2, Math.hypot(rise, run), .24, .05, o.open, { col: false, rz: Math.atan2(rise, run) }); }
    else for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const X = x + i * d, zz = z + s * w / 2; s > 0 ? this.quad([X, y, zz], [d, 0, 0], [0, (i + 1) * h, 0], mat.side || mat.riser || mat, { ...o, uo: X, vo: y }) : this.quad([X + d, y, zz], [-d, 0, 0], [0, (i + 1) * h, 0], mat.side || mat.riser || mat, { ...o, uo: -X, vo: y }); }
    this.ramp(x, y, z, w, rise, run, { ...o, th: o.open ? .2 : 0 });
  }
  ramp(x, y, z, w, rise, run, o = {}) { this.push(x, y, z); this.cols.push({ t: 'ramp', m: this.m, w, rise, run, th: o.th || 0, surf: o.surf || 'concrete' }); this.pop(); }
  // ---- lights, signs, props
  lamp(type, x, y, z, color, power, o = {}) { const c = color.map(v => v * power); if (type === 'rect') { const u = xd(this.m, o.u), v = xd(this.m, o.v); this.lamps.push({ type: 1, p: xp(this.m, [x, y, z]), u, v, n: nrm(cross(u, v)), c, r: 0, cone: 0 }); } else this.lamps.push({ type: type === 'spot' ? 2 : 0, p: xp(this.m, [x, y, z]), u: [0, 0, 0], v: [0, 0, 0], n: xd(this.m, nrm(o.dir || [0, -1, 0])), c, r: o.r || .08, cone: Math.cos((o.angle || 50) * Math.PI / 180) }); }
  /** flat sign facing +z (before ry). s = {k: style key, t: text ...}; glow = emitted strength */
  sign(x, y, z, w, h, ry, s) { this.push(x, y, z, ry); const id = this.signs.length; this.signs.push({ ...s, w, h }); const g = s.glow || 0; this.quad([-w / 2, -h / 2, 0], [w, 0, 0], [0, h, 0], g ? 'sign_glow' : 'sign', { uv: [[0, 0], [1, 0], [0, 1], [1, 1]], sign: id, noShadow: true }); if (g) this.lamp('rect', 0, 0, .03, s.gc || [1, .9, .8], g, { u: [w / 2, 0, 0], v: [0, h / 2, 0] }); if (s.box) this.box(0, -h / 2 - .03, -s.box / 2 - .005, w + .06, h + .06, s.box, s.bm || 'dark', { col: false, bev: .015, skip: '' }); this.pop(); }
  prop(n, x, y, z, ry = 0, o = {}) { this.push(x, y, z, ry, o.rx || 0, o.rz || 0); this.props.push({ n, m: this.m, s: o.s || 1, tint: o.tint || null }); if (o.box) { const [w, h, d, dx = 0, dy = 0, dz = 0] = o.box; this.solid(dx, dy, dz, w, h, d, { surf: o.surf || 'metal' }); } if (o.cyl) this.colCyl(0, 0, 0, o.cyl[0], o.cyl[1], { surf: o.surf || 'metal' }); this.pop(); }
  water(x, y, z, w, d, kind = 0) { this.waters.push({ p: xp(this.m, [x, y, z]), w, d, ry: Math.atan2(-this.m[2], this.m[0]), kind }); }
  shaft(x, y, z, w, d, len_, dir) { this.shafts.push({ p: xp(this.m, [x, y, z]), w, d, len: len_, dir }); }
  spawn(team, x, y, z, ry = 0) { const d = xd(this.m, [Math.sin(ry), 0, Math.cos(ry)]); this.spawns[(team + this.side) % 2].push({ p: xp(this.m, [x, y, z]), yaw: Math.atan2(d[0], d[2]) }); }
  wire(a, b, sag, r = .012) { this.wires.push({ a: xp(this.m, a), b: xp(this.m, b), sag, r }); }
}

// ---------------------------------------------------------------- lightmap atlas
export function pack(patches, hidden, dens, size) {
  const L = []; patches.forEach((p, i) => { if (hidden && hidden[i] || p.noBake) { p.r = null; return; } const w = Math.min(size - 2, Math.max(2, Math.ceil(p.w * dens * p.dens) + 1)), h = Math.min(size - 2, Math.max(2, Math.ceil(p.h * dens * p.dens) + 1)); p.r = { x: 0, y: 0, w, h, i, rot: false }; if (h > w) { p.r.rot = true; p.r.w = h; p.r.h = w; } L.push(p.r); });
  L.sort((a, b) => b.h - a.h || b.w - a.w || a.i - b.i); const sh = []; let y = 0;
  for (const r of L) { const W = r.w + (r.w & 1), H = r.h + (r.h & 1); let s = null; for (const q of sh) if (q.h >= H && q.x + W <= size && q.h <= H * 1.5 + 2) { s = q; break; } if (!s) { if (y + H > size) return false; s = { y, h: H, x: 0 }; y += H; sh.push(s); } r.x = s.x; r.y = s.y; s.x += W; }
  return y / size;
}
/** lightmap uv of a patch-grid vertex (texel centres sit exactly on patch borders) */
export function lmuv(p, i, j, size) { const r = p.r; let u = i / p.nu, v = j / p.nv; if (r.rot) [u, v] = [v, u]; return [(r.x + .5 + u * (r.w - 1)) / size, (r.y + .5 + v * (r.h - 1)) / size]; }

// ---------------------------------------------------------------- collider -> triangles
export function colliderTris(c) {
  const T = [], q = (a, b, d, e) => { T.push(a, b, d, a, d, e); }, X = p => xp(c.m, p);
  if (c.t === 'box') { const [x, y, z] = c.h, P = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]].map(X); q(P[4], P[5], P[6], P[7]); q(P[1], P[0], P[3], P[2]); q(P[5], P[1], P[2], P[6]); q(P[0], P[4], P[7], P[3]); q(P[7], P[6], P[2], P[3]); q(P[0], P[1], P[5], P[4]); }
  else if (c.t === 'cyl') { const S = 12, a = [], b = []; for (let i = 0; i < S; i++) { const g = i / S * Math.PI * 2 + .2618, k = c.r * 1.015; a.push(X([Math.cos(g) * k, 0, Math.sin(g) * k])); b.push(X([Math.cos(g) * k, c.H, Math.sin(g) * k])); } const t = X([0, c.H, 0]), o = X([0, 0, 0]); for (let i = 0; i < S; i++) { const j = (i + 1) % S; q(a[j], a[i], b[i], b[j]); T.push(b[j], b[i], t); T.push(a[i], a[j], o); } }
  else if (c.t === 'ramp') { const w = c.w / 2, h = c.rise, r = c.run, b = c.th; const A = [0, 0, -w], B = [0, 0, w], C = [r, h, w], D = [r, h, -w]; if (b) { const E = [0, -b, -w], F = [0, -b, w], G = [r, h - b, w], H = [r, h - b, -w]; const P = [A, B, C, D, E, F, G, H].map(X); q(P[0], P[1], P[2], P[3]); q(P[5], P[4], P[7], P[6]); q(P[1], P[5], P[6], P[2]); q(P[4], P[0], P[3], P[7]); q(P[3], P[2], P[6], P[7]); q(P[1], P[0], P[4], P[5]); } else { const E = [r, 0, w], F = [r, 0, -w]; const P = [A, B, C, D, E, F].map(X); q(P[0], P[1], P[2], P[3]); T.push(P[1], P[4], P[2], P[5], P[0], P[3]); q(P[4], P[5], P[3], P[2]); q(P[1], P[0], P[5], P[4]); } }
  return T;
}
export { xp, xd, compose };
