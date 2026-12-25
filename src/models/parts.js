// 배 부품: 선체, 돛, 깃발, 등롱, 해골, 용머리
import * as THREE from '../../vendor/three.module.min.js';
import { Geo, Sculpt, PAT, mtx } from './geo.js';
import { Rng, lerp, smooth, clamp } from '../core/math.js';

export const COL = {
  wood: '#8a5230', woodD: '#5e3420', woodL: '#a86c3e', red: '#a3301e', green: '#2f7562', gold: '#d8a23a', iron: '#4b5560', steel: '#c4ccd4',
  shell: '#256a62', cloth: '#ead9ae', ink: '#17110f', paper: '#f2dfae', white: '#f4ecd8', jade: '#3f9c74', blue: '#24507f',
  gwood: '#4a4f58', gwoodD: '#2e323b', gcloth: '#8f9c98', ghost: '#5dffb4', bone: '#d9d2b8',
};

// ---- 선체 옆판. f(t) → {hb,ht,yb,yt,zl}  (t: -1 고물 .. 1 이물)
export function hull(g, L, f, K = 14, S = 6, col = COL.wood, pat = PAT.WOOD, inner = null) {
  const st = []; for (let k = 0; k <= K; k++) { const t = (k / K) * 2 - 1, o = f(t); const r = []; for (let i = 0; i <= S; i++) { const s = i / S; const x = lerp(o.hb, o.ht, Math.pow(s, 0.62)); r.push([x, lerp(o.yb, o.yt, s), t * L + (o.zl || 0) * s]); } st.push(r); }
  g.ink(col, pat); g.mirror(() => { g.loft(st, { closed: false, caps: [false, false] }); });
  // 이물/고물 판
  const face = (r, dir) => { for (let i = 0; i < S; i++) { const a = r[i], b = r[i + 1]; const A = [-a[0], a[1], a[2]], B = a, C = b, D = [-b[0], b[1], b[2]]; const w = a[0] * 2, y0 = a[1], y1 = b[1]; if (dir > 0) g.quad(A, B, C, D, [0, y0, w, y0, w, y1, 0, y1]); else g.quad(B, A, D, C, [0, y0, w, y0, w, y1, 0, y1]); } };
  face(st[K], 1); face(st[0], -1);
  // 갑판
  g.ink(inner || COL.woodL, pat); for (let k = 0; k < K; k++) { const a = st[k][S], b = st[k + 1][S]; const d = inner ? 0.55 : 0.04; g.quad([a[0] - 0.05, a[1] - d, a[2]], [-a[0] + 0.05, a[1] - d, a[2]], [-b[0] + 0.05, b[1] - d, b[2]], [b[0] - 0.05, b[1] - d, b[2]], [0, a[2], a[0] * 2, a[2], b[0] * 2, b[2], 0, b[2]]); }
  // 뱃전 난간목
  g.ink(COL.woodD, PAT.NONE); if (inner) g.ink(col, PAT.NONE);
  g.mirror(() => { g.tube(st.map((r) => [r[S][0], r[S][1] + 0.02, r[S][2]]), 0.15, 5); });
  return st;
}

// ---- 두께 있는 천/판. pos(u,v)→[x,y,z], keep(i,j), sway(u,v)
export function sheet(g, C, Rw, W, H, pos, { keep = () => true, sway = null, th = 0.07, uv = null } = {}) {
  const base = g.mt.slice(); const at = (i, j) => pos(i / C, j / Rw);
  const nr = (i, j) => { const a = at(Math.max(0, i - 1), j), b = at(Math.min(C, i + 1), j), c = at(i, Math.max(0, j - 1)), d = at(i, Math.min(Rw, j + 1)); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
  const V = [[], []]; for (let j = 0; j <= Rw; j++) for (let i = 0; i <= C; i++) { const p = at(i, j), n = nr(i, j), u = i / C, v = j / Rw; if (sway) g.mt = [base[0], base[1], sway(u, v), base[3]]; const t = uv ? uv(u, v) : [u * W, v * H]; V[0].push(g.vert(p[0] + n[0] * th / 2, p[1] + n[1] * th / 2, p[2] + n[2] * th / 2, ...n, ...t)); V[1].push(g.vert(p[0] - n[0] * th / 2, p[1] - n[1] * th / 2, p[2] - n[2] * th / 2, -n[0], -n[1], -n[2], ...t)); }
  const id = (i, j) => j * (C + 1) + i, k = (i, j) => i >= 0 && j >= 0 && i < C && j < Rw && keep(i, j);
  const side = (a, b) => { const P = (q, s) => [g.p[V[s][q] * 3], g.p[V[s][q] * 3 + 1], g.p[V[s][q] * 3 + 2]]; const m = g.M; g.M = new THREE.Matrix4(); const fl = g._flip; g._flip = false; const sa = V[0][a]; const mt0 = g.mt; g.mt = g.m.slice(sa * 4, sa * 4 + 4); if (fl) g.quad(P(b, 0), P(a, 0), P(a, 1), P(b, 1)); else g.quad(P(a, 0), P(a, 1), P(b, 1), P(b, 0)); g.mt = mt0; g._flip = fl; g.M = m; };
  for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) if (k(i, j)) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    g.tri(V[0][a], V[0][b], V[0][c]); g.tri(V[0][a], V[0][c], V[0][d]); g.tri(V[1][a], V[1][c], V[1][b]); g.tri(V[1][a], V[1][d], V[1][c]);
    if (!k(i, j - 1)) side(a, b); if (!k(i + 1, j)) side(b, c); if (!k(i, j + 1)) side(c, d); if (!k(i - 1, j)) side(d, a);
  }
  g.mt = base; return g;
}

// 활대 달린 네모 돛 (찢김 정도 tear)
export function sail(g, x, y, z, w, h, { bulge = 0.9, tear = 0, col = COL.cloth, seed = 1, rows = 5, cols = 7, sway = 0.05, lean = 0 } = {}) {
  const r = new Rng(seed * 991); const hole = Array.from({ length: rows * cols }, (_, k) => { const j = Math.floor(k / cols), i = k % cols; const edge = Math.max(Math.abs(i - (cols - 1) / 2) / (cols / 2), 1 - j / rows); return r.f() < tear * (0.12 + edge * 0.55); });
  const jit = Array.from({ length: cols + 1 }, () => r.s1()); const js = Array.from({ length: (rows + 1) * 2 }, () => r.f());
  g.ink(col, PAT.SAIL);
  sheet(g, cols, rows, w, h, (u, v) => { const e = (u * 2 - 1); const ii = Math.round(u * cols), jj = Math.round(v * rows); let ww = w * (0.5 + 0.03 * v); if (tear && (ii === 0 || ii === cols)) ww *= 1 - tear * 0.30 * js[jj + (ii ? rows + 1 : 0)]; const yy = v * h + (jj === 0 ? jit[ii] * tear * h * 0.16 : 0); return [x + e * ww, y + yy, z + bulge * (1 - e * e) * (0.35 + 0.65 * Math.sin(Math.PI * clamp(v * 0.9 + 0.05))) + lean * v]; }, { keep: (i, j) => !hole[j * cols + i], sway: (u, v) => sway * (1 - v * 0.7) });
  g.ink(COL.woodD); for (let j = 1; j <= rows; j++) { if (j % 1) continue; const yy = y + (j / rows) * h; const b = bulge * (0.35 + 0.65 * Math.sin(Math.PI * clamp((j / rows) * 0.9 + 0.05))); const pts = []; for (let i = 0; i <= 6; i++) { const e = (i / 6) * 2 - 1; pts.push([x + e * w * 0.53, yy, z + b * (1 - e * e) + lean * (j / rows) - 0.10]); } g.tube(pts, j === rows ? 0.13 : 0.06, 4); }
}

// 깃발: 깃대 뒤(-z)로 휘날린다
export function flag(g, x, y, z, w, h, col, { tri = false, sway = 0.55, pat = PAT.CLOTH, uv = null, C = 9, R = 4, flame = 0 } = {}) {
  g.ink(col, pat); sheet(g, C, R, w, h, (u, v) => { const k = tri ? 1 - u * 0.96 : 1; const fl = flame && (v === 0 || v === 1) ? Math.abs(Math.sin(u * Math.PI * 3.5)) * flame * (v ? 1 : -1) : 0; return [x, y + (v - 0.5) * h * k + h * 0.5 + fl, z - u * w]; }, { sway: (u) => sway * u * (0.4 + u * 0.6), uv, th: 0.06 });
}

export function lantern(g, x, y, z, s = 1, col = '#ffb347', emi = 1) {
  g.ink(COL.ink).cyl(0.16 * s, 0.16 * s, 0.10 * s, 6, x, y + 0.42 * s, z).cyl(0.14 * s, 0.14 * s, 0.10 * s, 6, x, y - 0.46 * s, z);
  g.ink(col, 0, emi).sphere(0.40 * s, x, y, z, 1, 1.1, 1, 8, 6);
}

export function mast(g, x, y, z, h, r = 0.22, col = COL.wood) { g.ink(col, PAT.WOOD).cyl(r, r * 0.6, h, 7, x, y, z); g.ink(COL.gold, 0, 0, 0.5).sphere(r * 0.95, x, y + h + 0.1, z, 1, 1, 1, 7, 5); }

// 해골 머리 (SDF)
const _skull = new Map();
export function skullRaw(cell = 0.085) {
  if (_skull.has(cell)) return _skull.get(cell); const s = new Sculpt(); s.ink(COL.bone, PAT.BONE);
  s.ell(0, 0.25, -0.1, 0.86, 0.82, 0.95, 0.1).ell(0, -0.25, 0.45, 0.56, 0.42, 0.5, 0.3).ell(0.50, -0.12, 0.45, 0.24, 0.17, 0.3, 0.15, null, true);
  s.box(0, -0.62, 0.52, 0.36, 0.16, 0.30, 0.1, 0.12); s.cap(0.30, 0.42, 0.72, 0.62, 0.30, 0.5, 0.13, 0.10, 0.12, true);
  s.ink('#0c1512', 0, 0).ell(0.36, 0.10, 0.84, 0.23, 0.22, 0.34, 0.05, null, true, 1).ell(0, -0.24, 1.0, 0.10, 0.15, 0.22, 0.04, null, false, 1);
  s.ink('#1a1a18').box(0, -0.56, 0.86, 0.30, 0.02, 0.2, 0.01, 0.02, null, false, 1); for (const x of [0.0, 0.13, 0.26]) s.box(x, -0.56, 0.88, 0.012, 0.13, 0.2, 0.004, 0.02, null, true, 1);
  s.ink(COL.ghost, 0, 1).ell(0.36, 0.10, 0.66, 0.12, 0.12, 0.12, 0.02, null, true);
  const m = s.mesh([-1.1, -1, -1.25, 1.1, 1.25, 1.35], cell); _skull.set(cell, m); return m;
}

// 용머리. pal: 색, horn: 뿔 유무. 원점은 목 밑동, +z 를 본다.
export function dragonHead({ skin = COL.jade, belly = '#e0ae52', mane = '#cf3f22', horn = '#efe0ae', eye = '#ffd45a', brow = '#e9862a', hornless = false, cell = 0.088, neck = true, dark = false, mouthCol = '#b3261a' } = {}) {
  const s = new Sculpt(); const T = dark ? '#d8d0c0' : '#fbf3dc';
  if (neck) { s.ink(skin, PAT.NONE); s.chain([[0, -0.9, -1.9], [0, 0.35, -0.7], [0, 1.35, 0.35], [0, 2.1, 1.2]], 1.0, 0.70, 0.3); s.ink(belly, 0); s.chain([[0, -0.75, -1.0], [0, 0.35, 0.05], [0, 1.2, 0.95]], 0.74, 0.48, 0.10); for (let i = 0; i < 5; i++) { const t = i / 4; s.ink(belly).ell(0, lerp(-0.62, 1.05, t), lerp(-0.62, 1.18, t), lerp(0.70, 0.46, t), 0.13, 0.22, 0.05, [-0.7, 0, 0]); } }
  s.ink(skin); s.ell(0, 2.42, 1.85, 0.86, 0.70, 1.0, 0.25); s.cap(0, 2.50, 2.3, 0, 2.30, 3.85, 0.62, 0.44, 0.28); s.ell(0.58, 2.12, 2.05, 0.36, 0.42, 0.62, 0.22, null, true);
  // 코
  s.ell(0, 2.56, 4.02, 0.50, 0.30, 0.34, 0.16); s.ell(0.33, 2.60, 4.08, 0.23, 0.22, 0.26, 0.08, null, true); s.ink('#1a0d0a').ell(0.36, 2.62, 4.34, 0.10, 0.09, 0.14, 0.04, null, true, 1);
  s.ink(brow).cap(0, 2.92, 2.6, 0, 2.86, 3.7, 0.13, 0.08, 0.10);
  // 입술과 이빨
  s.ink(mouthCol).cap(0.50, 1.98, 2.0, 0.36, 2.02, 3.95, 0.13, 0.11, 0.08, true); s.ink(mouthCol).ell(0, 2.05, 3.0, 0.42, 0.12, 1.1, 0.08);
  s.ink(T); s.cap(0.36, 1.98, 3.96, 0.40, 1.42, 4.06, 0.12, 0.025, 0.03, true); for (let i = 0; i < 5; i++) s.cap(0.40 + 0.02 * i, 1.95, 3.6 - i * 0.32, 0.41 + 0.02 * i, 1.70, 3.62 - i * 0.32, 0.075, 0.02, 0.02, true);
  // 눈
  s.ink(skin).ell(0.52, 2.86, 2.52, 0.34, 0.30, 0.38, 0.14, null, true); s.ink(eye, 0, dark ? 1 : 0.55).ell(0.64, 2.86, 2.66, 0.235, 0.215, 0.24, 0.02, null, true); s.ink('#120806').ell(0.79, 2.88, 2.82, 0.10, 0.13, 0.09, 0.015, null, true);
  // 불꽃 눈썹, 갈기
  s.ink(brow).chain([[0.42, 3.08, 2.86], [0.82, 3.24, 2.42], [1.10, 3.62, 1.80], [1.18, 4.02, 1.25]], 0.17, 0.03, 0.07, true); s.chain([[0.66, 3.12, 2.4], [1.02, 3.22, 1.75], [1.34, 3.42, 1.1]], 0.14, 0.03, 0.06, true);
  s.ink(mane); for (const [a, b, c, d, r] of [[[0.45, 3.02, 1.5], [0.62, 3.5, 0.75], [0.70, 3.75, -0.1], 0, 0.20], [[0.74, 2.70, 1.35], [1.18, 2.95, 0.55], [1.42, 3.2, -0.35], 0, 0.21], [[0.80, 2.25, 1.35], [1.28, 2.2, 0.55], [1.62, 2.3, -0.3], 0, 0.20], [[0.72, 1.80, 1.35], [1.14, 1.55, 0.65], [1.36, 1.45, -0.05], 0, 0.18], [[0.0, 3.12, 1.35], [0.0, 3.65, 0.45], [0.0, 3.9, -0.45], 0, 0.21], [[0.30, 2.6, 0.7], [0.45, 2.9, -0.3], [0.5, 2.9, -1.2], 0, 0.2], [[0.55, 1.95, 0.6], [0.95, 1.8, -0.3], [1.1, 1.75, -1.0], 0, 0.17], [[0.0, 2.6, 0.4], [0.0, 2.7, -0.6], [0, 2.5, -1.4], 0, 0.2]]) s.chain([a, b, c], r, 0.03, 0.08, a[0] > 0.01);
  s.ink(skin).ell(1.0, 2.58, 1.55, 0.13, 0.22, 0.42, 0.08, [0.3, -0.6, 0], true);
  // 뿔
  if (!hornless) { s.ink(horn, 0, 0, 0.3); s.chain([[0.36, 3.05, 1.75], [0.60, 3.72, 1.10], [0.72, 4.35, 0.42], [0.86, 4.95, -0.42]], 0.17, 0.04, 0.06, true); s.chain([[0.62, 3.80, 1.0], [1.02, 4.22, 0.98], [1.22, 4.62, 0.75]], 0.10, 0.025, 0.05, true); s.chain([[0.72, 4.30, 0.45], [1.08, 4.62, 0.3]], 0.08, 0.02, 0.04, true); }
  const up = s.mesh([-2.1, neck ? -1.95 : 0.9, neck ? -3.1 : -1.6, 2.1, 5.15, 4.6], cell);
  // 아래턱 (따로 움직인다)
  const j = new Sculpt(); j.ink(skin).cap(0, 1.62, 1.9, 0, 1.38, 3.55, 0.46, 0.34, 0.1).ell(0.34, 1.60, 2.0, 0.30, 0.32, 0.5, 0.2, null, true); j.ink(mouthCol).ell(0, 1.66, 2.95, 0.34, 0.13, 0.95, 0.05); j.ink('#e0533a').chain([[0, 1.72, 2.2], [0, 1.80, 3.1], [0, 1.74, 3.8], [0, 1.92, 4.2]], 0.17, 0.07, 0.05);
  j.ink(T).cap(0.27, 1.55, 3.66, 0.30, 1.98, 3.74, 0.09, 0.02, 0.02, true); for (let i = 0; i < 4; i++) j.cap(0.33 + 0.015 * i, 1.62, 3.3 - i * 0.32, 0.34 + 0.015 * i, 1.84, 3.3 - i * 0.32, 0.065, 0.02, 0.02, true);
  j.ink(mane); j.chain([[0, 1.1, 3.4], [0, 0.72, 3.5], [0, 0.40, 3.3]], 0.17, 0.03, 0.08); j.chain([[0.2, 1.15, 3.0], [0.3, 0.75, 2.95], [0.32, 0.45, 2.7]], 0.15, 0.03, 0.08, true); j.chain([[0.36, 1.25, 2.4], [0.5, 0.9, 2.2], [0.52, 0.65, 1.9]], 0.13, 0.03, 0.08, true);
  const lo = j.mesh([-1.0, 0.2, 1.1, 1.0, 2.2, 4.5], cell);
  // 수염은 가는 관으로
  const w = new Geo(); w.ink(brow, 0, 0, 0, 0.0); w.mirror(() => { const pts = [[0.42, 2.38, 4.05], [0.95, 2.22, 4.35], [1.55, 2.42, 4.2], [2.05, 2.85, 3.65], [2.35, 3.1, 2.8], [2.45, 3.05, 2.0]]; w.tube(pts, (t) => 0.075 * (1 - t) + 0.012, 5); });
  return { up, lo, whisker: w };
}
export { Geo, Sculpt, PAT, mtx };
