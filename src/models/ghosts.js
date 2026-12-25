// 귀선(鬼船) 함대와 아군 판옥선, 보물배, 백골대장선
import { Geo, PAT, COL, hull, sheet, sail, flag, lantern, mast, skullRaw, Sculpt } from './parts.js';
import { Rng, lerp, smooth } from '../core/math.js';

const G = COL.ghost;
// 부서진 옆판에 드러난 늑골
function ribs(g, L, f, n, seed, h = 0.9) { const r = new Rng(seed); g.ink(COL.gwoodD); g.mirror(() => { for (let i = 0; i < n; i++) { const t = lerp(-0.8, 0.8, (i + 0.5) / n), o = f(t), z = t * L; const k = r.r(0.5, 1) * h; g.tube([[o.ht * 0.9, o.yt - 0.6, z], [o.ht + 0.12, o.yt + 0.1, z], [o.ht + 0.02, o.yt + k * 0.6, z], [o.ht * 0.8, o.yt + k, z + r.s1() * 0.1]], (t) => 0.12 * (1 - t * 0.7), 4); } }); }
function planks(g, L, f, n, seed) { const r = new Rng(seed); for (let i = 0; i < n; i++) { const t = r.r(-0.85, 0.85), o = f(t); g.ink(r.chance(0.5) ? COL.gwood : COL.gwoodD, PAT.WOOD); const sd = r.chance(0.5) ? 1 : -1; g.at(sd * (o.ht + 0.02), o.yt + r.r(-0.1, 0.35), t * L, r.s1() * 0.35, 0, sd * r.r(-0.2, 0.3), 1, () => g.box(0.10, 0.38, r.r(1.2, 2.6))); } }

// 조각귀선: 작고 빠르다 (길이 9)
export function skiff() {
  const g = new Geo(), L = 4.4, f = (t) => { const a = Math.abs(t); return { hb: 0.85 * (1 - 0.55 * a ** 2.4), ht: 1.45 * (1 - (t > 0 ? 0.62 : 0.35) * a ** 2.2), yb: -0.9 + 0.75 * a ** 2.6, yt: 0.95 + (t > 0 ? 1.05 : 0.8) * a ** 2.4, zl: t > 0 ? 0.8 * smooth(0.5, 1, t) : -0.4 * smooth(0.5, 1, -t) }; };
  hull(g, L, f, 9, 4, COL.gwood, PAT.WOOD, COL.gwoodD); ribs(g, L, f, 4, 3, 0.8); planks(g, L, f, 4, 5);
  mast(g, 0, 0.3, 0.2, 5.6, 0.13, COL.gwoodD); sail(g, 0, 2.0, 0.35, 3.3, 3.4, { tear: 0.85, col: COL.gcloth, seed: 2, rows: 4, cols: 6, bulge: 0.7, sway: 0.09 });
  g.ink(COL.gwoodD).tube([[0, 1.9, 4.6], [0, 2.6, 5.2], [0, 2.9, 5.1]], 0.09, 5); g.at(0, 2.35, 4.9, 0.1, 0, 0, 0.62, () => g.raw(skullRaw(0.15)));
  g.ink(COL.gwoodD).tube([[0, 1.6, -4.2], [0, 3.0, -4.7], [0, 3.1, -5.1]], 0.07, 5); lantern(g, 0, 2.6, -5.1, 0.75, G); return g.build();
}
// 사수귀선: 옆구리로 귀화탄을 쏜다 (길이 17)
const gf = (t) => { const a = Math.abs(t); return { hb: 1.8 * (1 - 0.42 * a ** 2.6), ht: 2.7 * (1 - (t > 0 ? 0.42 : 0.28) * a ** 2.8), yb: -1.5 + 1.1 * a ** 3, yt: 1.6 + (t > 0 ? 0.9 : 1.1) * a ** 3, zl: t > 0 ? 1.2 * smooth(0.5, 1, t) : -0.7 * smooth(0.5, 1, -t) }; };
export function gunner() {
  const g = new Geo(), L = 8; hull(g, L, gf, 11, 5, COL.gwood, PAT.WOOD, COL.gwoodD);
  // 무너진 이층 방패판
  const r = new Rng(17); g.mirror((_, s) => { for (let i = 0; i < 6; i++) { const a = lerp(-6.2, 5.2, i / 6), b = lerp(-6.2, 5.2, (i + 1) / 6), h = r.r(0.9, 1.9), x = 2.72 - (i === 5 ? 0.25 : 0); g.ink(i % 2 ? COL.gwood : '#3c424e', PAT.WOOD); g.box(0.16, h, b - a - 0.12, x, 1.55 + h / 2, (a + b) / 2); g.ink(COL.gwoodD).box(0.22, 2.1, 0.2, x, 2.5, a); if (i % 2 === 0) { g.ink('#0a1512').box(0.20, 0.55, 0.62, x + 0.01, 2.05, (a + b) / 2); g.ink(G, 0, 0.9).box(0.12, 0.34, 0.40, x + 0.06, 2.05, (a + b) / 2); g.ink(COL.gwoodD); g.at(x + 0.05, 2.05, (a + b) / 2, 0, 0, -Math.PI / 2, 1, () => g.cyl(0.17, 0.14, 0.8, 7)); } } });
  g.ink(COL.gwoodD, PAT.WOOD).box(5.0, 0.16, 3.4, 0, 3.5, -5.6); g.ink(COL.gwood, PAT.WOOD); g.mirror(() => g.box(0.14, 1.1, 3.4, 2.4, 4.0, -5.6)); g.box(4.9, 1.1, 0.14, 0, 4.0, -7.3); planks(g, L, gf, 7, 9);
  mast(g, 0, 1.2, 1.6, 9.0, 0.19, COL.gwoodD); sail(g, 0, 3.8, 1.85, 5.4, 5.6, { tear: 0.75, col: COL.gcloth, seed: 5, bulge: 1.0, sway: 0.10 });
  mast(g, 0, 3.4, -4.6, 6.0, 0.15, COL.gwoodD); sail(g, 0, 5.4, -4.4, 4.0, 3.6, { tear: 0.9, col: '#7d8a8a', seed: 8, rows: 4, bulge: 0.8, sway: 0.1 });
  g.at(0, 2.2, 8.7, 0.12, 0, 0, 0.95, () => g.raw(skullRaw(0.12))); g.mirror(() => { g.ink(COL.gwoodD).tube([[2.2, 3.4, -7.3], [2.7, 4.8, -7.9], [2.9, 4.8, -8.2]], 0.07, 5); lantern(g, 2.9, 4.2, -8.2, 0.8, G); }); return g.build();
}
// 화공귀선: 불붙은 통을 싣고 들이받는다 (길이 11)
export function fireship() {
  const g = new Geo(), L = 5.2, f = (t) => { const a = Math.abs(t); return { hb: 1.2 * (1 - 0.45 * a ** 2.4), ht: 1.9 * (1 - 0.42 * a ** 2.4), yb: -1.1 + 0.8 * a ** 3, yt: 1.1 + 0.8 * a ** 2.6, zl: t > 0 ? 0.8 * smooth(0.5, 1, t) : -0.4 * smooth(0.5, 1, -t) }; };
  hull(g, L, f, 9, 4, '#3a2a26', PAT.WOOD, '#1d1412'); const r = new Rng(4);
  for (const [x, z, y] of [[-0.75, -2.2, 0.6], [0.75, -2.2, 0.6], [0, -1.0, 0.6], [-0.8, 0.4, 0.6], [0.8, 0.4, 0.6], [0, 1.7, 0.6], [-0.4, -1.8, 1.75], [0.45, -0.3, 1.75], [0, 0.9, 1.7]]) { g.ink('#6b2f1c', PAT.WOOD).at(x, y, z, r.s1() * 0.1, r.f() * 3, 0, 1, () => { g.cyl(0.46, 0.56, 0.55, 9).cyl(0.56, 0.46, 0.55, 9, 0, 0.55, 0); g.ink('#ffb14a', 0, 1).cyl(0.36, 0.34, 0.08, 8, 0, 1.08, 0); g.ink('#1a1310').cyl(0.60, 0.60, 0.10, 9, 0, 0.5, 0, false); }); }
  g.ink('#ff7a2c', 0, 0.9); for (let i = 0; i < 9; i++) { const a = r.r(-1.2, 1.2), z = r.r(-3, 2.6); g.cyl(0.30, 0, r.r(0.9, 1.9), 5, a, 1.5, z, false); }
  g.ink('#241a17'); g.mirror(() => { for (const z of [-3, -1, 1, 3]) g.tube([[1.6, 1.1, z], [2.0, 1.9, z], [1.7, 2.7, z + 0.2]], (t) => 0.10 * (1 - t * 0.6), 4); }); g.ink('#c9ccd0', 0, 0, 0.9); for (const x of [-0.5, 0, 0.5]) g.at(x, 1.3, 5.6, Math.PI / 2 - 0.1, 0, 0, 1, () => g.cyl(0.14, 0, 1.6, 5)); return g.build();
}
// 철갑귀선: 앞은 철벽, 옆과 뒤가 약하다 (길이 20)
export function armored() {
  const g = new Geo(), L = 9, f = (t) => { const a = Math.abs(t); return { hb: 2.5 * (1 - 0.34 * a ** 2.6), ht: 3.5 * (1 - 0.30 * a ** 3), yb: -1.7 + 1.1 * a ** 3, yt: 1.7 + 0.7 * a ** 3, zl: t > 0 ? 1.0 * smooth(0.5, 1, t) : -0.7 * smooth(0.5, 1, -t) }; };
  hull(g, L, f, 11, 5, '#454b58', PAT.WOOD, COL.gwoodD); planks(g, L, f, 4, 21);
  // 앞 방패: 휜 철판
  const P = (u, v) => { const a = (u - 0.5) * 2.5; return [Math.sin(a) * 4.3, 0.2 + v * 5.6, 5.4 + Math.cos(a) * 4.6 - v * v * 1.5]; }; g.ink('#5a6472', PAT.IRON, 0, 0.6); sheet(g, 10, 5, 9.5, 5.6, P, { th: 0.4 });
  g.ink('#b8c0c8', 0, 0, 0.9); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const u = 0.12 + i * 0.19, v = 0.22 + j * 0.27, p = P(u, v), a = (u - 0.5) * 2.5; g.at(p[0], p[1], p[2], Math.PI / 2 - 0.15, a, 0, 1, () => g.cyl(0.24, 0, 1.15, 5)); }
  g.ink(G, 0, 0.95); g.mirror(() => g.at(1.35, 3.4, 9.3, 0, 0.32, -0.35, 1, () => g.box(1.2, 0.30, 0.5)));
  g.ink('#3a404c', PAT.WOOD).box(5.6, 2.4, 9, 0, 2.7, -1.6, [0.86, 0.94]); g.ink('#5a6472', PAT.IRON, 0, 0.5).box(5.2, 0.3, 9.4, 0, 4.0, -1.6); g.ink(G, 0, 0.8); g.mirror(() => { for (const z of [-4.4, -1.8, 0.8]) g.box(0.12, 0.5, 0.7, 2.62, 2.8, z); });
  mast(g, 0, 4.0, -2.6, 6.2, 0.2, COL.gwoodD); sail(g, 0, 5.4, -2.35, 5.2, 4.2, { tear: 0.6, col: '#5d6670', seed: 13, rows: 4, bulge: 0.8, sway: 0.08 }); g.mirror(() => { g.ink(COL.gwoodD).tube([[2.6, 3.6, -7.6], [3.1, 4.8, -8.4], [3.3, 4.8, -8.7]], 0.08, 5); lantern(g, 3.3, 4.2, -8.7, 0.9, G); }); return g.build();
}
// 무당귀선: 굿판을 벌여 주위 귀선을 고치고 몰아친다 (길이 14)
export function shaman() {
  const g = new Geo(), L = 6.6, f = (t) => { const a = Math.abs(t); return { hb: 1.9 * (1 - 0.4 * a ** 2.4), ht: 2.7 * (1 - 0.34 * a ** 2.6), yb: -1.3 + 1.0 * a ** 3, yt: 1.3 + 1.2 * a ** 2.6, zl: 0.8 * t * a * a }; };
  hull(g, L, f, 10, 4, '#4a3f55', PAT.WOOD, '#2a2434'); g.ink('#6b3350', PAT.DAN).cyl(1.9, 1.6, 1.0, 8, 0, 1.0, 0); g.ink('#8a2f4a', PAT.WOOD); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.cyl(0.14, 0.14, 3.2, 6, Math.sin(a) * 1.5, 2.0, Math.cos(a) * 1.5); }
  // 기와 지붕 정자
  g.ink('#3d4654', PAT.TILE); const roof = (y, w, h) => { const n = 6, rr = []; for (let k = 0; k <= n; k++) { const t = k / n, s = lerp(w, 0.12, Math.pow(t, 0.75)); const up = 0.5 * Math.pow(1 - t, 3); const q = []; for (const [a, b] of [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]]) q.push([b * s * (a && b ? 1.06 : 1) * (1), y + t * h + (a && b ? up : 0), a * s * (a && b ? 1.06 : 1)]); rr.push(q.reverse()); } for (const q of rr) for (const p of q) { const z = p[2]; p[2] = -z; } g.loft(rr, { caps: [true, true] }); }; roof(5.1, 2.7, 1.9); g.ink(COL.gold, 0, 0, 0.6).sphere(0.28, 0, 7.2, 0);
  g.ink('#c05cff', 0, 1).sphere(0.75, 0, 3.6, 0, 1, 1.15, 1, 10, 7);
  // 오색 천과 부적 깃발
  const cs = ['#b5301c', '#24508a', '#d9a02c', '#e8e0c8', '#2f7562']; for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.ink('#3a2c38').cyl(0.07, 0.05, 6.4, 5, Math.sin(a) * 2.2, 1.4, Math.cos(a) * 3.6); flag(g, Math.sin(a) * 2.2, 5.4, Math.cos(a) * 3.6, 2.6, 0.85, cs[i], { tri: true, sway: 0.35, C: 6, R: 2 }); }
  g.mirror(() => { lantern(g, 2.0, 2.9, 5.2, 0.75, '#c05cff'); lantern(g, 2.0, 2.9, -5.4, 0.75, '#c05cff'); }); return g.build();
}
// 도깨비 보물배 (길이 10)
export function treasure() {
  const g = new Geo(), L = 4.8, f = (t) => { const a = Math.abs(t); return { hb: 1.7 * (1 - 0.35 * a ** 2.4), ht: 2.5 * (1 - 0.34 * a ** 2.4), yb: -1.2 + 0.8 * a ** 3, yt: 1.3 + 0.9 * a ** 2.4, zl: 0.7 * t * a * a }; };
  hull(g, L, f, 9, 4, '#a8431f', PAT.DAN, '#5e3420'); const r = new Rng(6); g.ink('#ffcf4a', 0, 0.22, 0.9); for (let i = 0; i < 60; i++) { const a = r.f() * 6.28, q = Math.sqrt(r.f()) * 1.9; g.at(Math.sin(a) * q, 1.1 + (1.9 - q) * 0.95 + r.f() * 0.25, Math.cos(a) * q * 1.4, r.s1() * 1.2, r.f() * 3, r.s1(), 1, () => g.cyl(0.24, 0.24, 0.08, 7)); }
  g.ink('#d8b27a', PAT.CLOTH); for (const [x, z] of [[-1.1, -2.6], [1.0, -2.8], [0.1, 2.8]]) { g.sphere(0.85, x, 1.8, z, 1, 0.95, 1, 9, 6); g.ink(COL.red).cyl(0.24, 0.34, 0.34, 7, x, 2.5, z); g.ink('#d8b27a', PAT.CLOTH); }
  // 도깨비 얼굴
  const s = new Sculpt(); s.ink('#4a8f6a').ell(0, 0, 0, 1.0, 0.95, 0.8, 0.1).ell(0, -0.05, 0.75, 0.32, 0.28, 0.3, 0.12); s.ink('#ffe06a', 0, 0.8).ell(0.40, 0.24, 0.62, 0.22, 0.20, 0.18, 0.03, null, true); s.ink('#120806').ell(0.38, 0.22, 0.80, 0.08, 0.10, 0.07, 0.02, null, true); s.ink('#8e1f14').ell(0, -0.48, 0.58, 0.55, 0.18, 0.25, 0.04); s.ink(COL.white).cap(0.30, -0.42, 0.72, 0.32, -0.08, 0.80, 0.09, 0.02, 0.03, true); s.ink(COL.gold).chain([[0, 0.8, 0.1], [0, 1.3, 0.15], [0, 1.75, 0.35]], 0.22, 0.03, 0.08); s.ink('#7a2f1a').chain([[0.1, 0.55, 0.72], [0.5, 0.62, 0.62], [0.85, 0.8, 0.35]], 0.11, 0.04, 0.05, true); g.at(0, 2.4, 5.0, 0, 0, 0, 1.0, () => g.raw(s.mesh([-1.3, -1.2, -1.0, 1.3, 2.0, 1.3], 0.09)));
  mast(g, 0, 1.2, -1.2, 5.4, 0.14, '#7a3a22'); flag(g, 0, 5.2, -1.3, 3.2, 1.3, '#d9a02c', { tri: true, flame: 0.12, sway: 0.4 }); g.mirror(() => lantern(g, 1.9, 2.9, 3.6, 0.7, '#ffb347')); return g.build();
}
// 아군 판옥선 (학익진)
export function panok() {
  const g = new Geo(), L = 7.6; hull(g, L, gf, 11, 5, COL.wood, PAT.WOOD, COL.woodL);
  g.mirror(() => { for (let i = 0; i < 6; i++) { const a = lerp(-6.2, 5.0, i / 6), b = lerp(-6.2, 5.0, (i + 1) / 6), x = 2.75; g.ink(COL.red, PAT.WOOD).box(0.16, 1.2, b - a - 0.1, x, 2.15, (a + b) / 2); g.ink(COL.green, PAT.DAN).box(0.20, 0.5, b - a, x, 3.0, (a + b) / 2); g.ink('#0c0908').box(0.22, 0.5, 0.6, x, 2.15, (a + b) / 2); g.ink('#59493a', 0, 0, 0.8).at(x, 2.15, (a + b) / 2, 0, 0, -Math.PI / 2, 1, () => g.cyl(0.18, 0.15, 0.85, 7)); } });
  g.ink(COL.woodL, PAT.WOOD).box(5.4, 0.16, 11.6, 0, 3.3, -0.6); g.ink(COL.green); g.mirror(() => { for (let i = 0; i <= 6; i++) g.box(0.14, 0.75, 0.14, 2.6, 3.7, -6.3 + i * 1.9); }); g.ink(COL.red); g.mirror(() => g.box(0.12, 0.12, 11.6, 2.6, 4.1, -0.6));
  // 장대(將臺)
  g.ink(COL.red); g.mirror(() => { for (const z of [-3.6, -1.0]) g.cyl(0.13, 0.13, 2.4, 6, 1.4, 3.3, z); }); g.ink('#3d5a5a', PAT.TILE); const w = 2.3, d = 2.2, y = 5.6; const rr = []; for (let k = 0; k <= 5; k++) { const t = k / 5, s = Math.pow(1 - t, 0.8); const c = 0.4 * Math.pow(1 - t, 3); rr.push([[w * s + 0.05, y + t * 1.3 + c, -2.3 - d * s], [w * s + 0.05, y + t * 1.3, -2.3], [w * s + 0.05, y + t * 1.3 + c, -2.3 + d * s], [0, y + t * 1.3, -2.3 + d * s], [-w * s - 0.05, y + t * 1.3 + c, -2.3 + d * s], [-w * s - 0.05, y + t * 1.3, -2.3], [-w * s - 0.05, y + t * 1.3 + c, -2.3 - d * s], [0, y + t * 1.3, -2.3 - d * s]]); } g.loft(rr.map((r) => r.map((p) => [p[0], p[2], p[1]])).map((r) => r.reverse()).map((r) => r.map((p) => [p[0], p[2], p[1]])), { caps: [true, true] });
  mast(g, 0, 3.2, 2.6, 7.4, 0.17); sail(g, 0, 5.0, 2.85, 4.8, 4.8, { bulge: 1.0, col: '#e4cf9c', sway: 0.04 }); flag(g, 0, 10.6, 2.6, 3.0, 1.0, '#24508a', { tri: true, flame: 0.1, C: 6, R: 2 }); g.mirror(() => lantern(g, 2.6, 3.9, 6.6, 0.75)); return g.build();
}
// 백골대장선 (길이 52)
export function flagship() {
  const g = new Geo(), L = 24, f = (t) => { const a = Math.abs(t); return { hb: 5.6 * (1 - 0.4 * a ** 2.6), ht: 8.6 * (1 - (t > 0 ? 0.42 : 0.26) * a ** 2.8), yb: -4 + 3 * a ** 3, yt: 5.0 + (t > 0 ? 2.6 : 3.2) * a ** 3, zl: t > 0 ? 3.6 * smooth(0.5, 1, t) : -2.0 * smooth(0.5, 1, -t) }; };
  hull(g, L, f, 18, 8, '#434956', PAT.WOOD, '#23262f'); planks(g, L, f, 16, 31);
  // 뱃전을 감싼 갈비뼈
  g.ink(COL.bone, PAT.BONE); g.mirror(() => { for (let i = 0; i < 9; i++) { const t = lerp(-0.78, 0.72, i / 8), o = f(t), z = t * L; g.tube([[o.hb * 0.9, -1.5, z], [o.ht + 0.9, 1.5, z + 0.3], [o.ht + 1.5, 4.6, z + 0.5], [o.ht + 1.1, 7.6, z + 0.5], [o.ht - 0.4, 9.6, z + 0.2], [o.ht - 2.0, 10.4, z - 0.3]], (k) => 0.55 * (1 - k * 0.78), 7); } });
  // 포문 3단
  g.mirror(() => { for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const t = lerp(-0.72, 0.62, i / 8), o = f(t), k = (r ? 4.1 : 2.2); const s = (k - o.yb) / (o.yt - o.yb), x = lerp(o.hb, o.ht, Math.pow(s, 0.62)); g.ink('#07100d').box(0.7, 1.0, 1.15, x - 0.18, k, t * L); g.ink(G, 0, 0.9).box(0.3, 0.6, 0.72, x - 0.02, k, t * L); g.ink(COL.gwoodD); g.at(x, k, t * L, 0, 0, -Math.PI / 2, 1, () => g.cyl(0.32, 0.26, 1.4, 7)); } });
  // 누각 3층
  const tr = (y, w, d, h, cz) => { g.ink('#3a3f4b', PAT.WOOD).box(w * 1.72, h, d * 1.72, 0, y + h / 2, cz); g.ink('#6e2430'); for (const sx of [-1, 1]) for (let i = 0; i <= 4; i++) { g.box(0.42, h + 0.1, 0.42, sx * w * 0.88, y + h / 2, cz + lerp(-1, 1, i / 4) * d * 0.88); } g.ink(G, 0, 0.75); g.mirror(() => { for (let i = 0; i < 4; i++) g.box(0.2, h * 0.42, d * 0.24, w * 0.86, y + h * 0.5, cz + (i - 1.5) * d * 0.44); }); for (const s of [-1, 1]) for (const x of [-0.45, 0.45]) g.box(w * 0.5, h * 0.42, 0.2, x * w, y + h * 0.5, cz + s * d * 0.86);
    const Y = y + h, rr = []; for (let k = 0; k <= 5; k++) { const t = k / 5, s = lerp(1.28, 0.62, Math.pow(t, 0.7)); const c = 1.1 * Math.pow(1 - t, 3); const A = w * s, D = d * s; rr.push([[A, Y + t * 1.7 + c, cz - D], [A, Y + t * 1.7, cz], [A, Y + t * 1.7 + c, cz + D], [0, Y + t * 1.7, cz + D], [-A, Y + t * 1.7 + c, cz + D], [-A, Y + t * 1.7, cz], [-A, Y + t * 1.7 + c, cz - D], [0, Y + t * 1.7, cz - D]].reverse()); } g.ink('#2b3340', PAT.TILE); g.loft(rr, { caps: [true, true] }); return Y + 1.7; };
  let y = 6.6; y = tr(y, 6.6, 7.2, 3.0, -9); y = tr(y - 0.2, 5.0, 5.4, 2.7, -9); y = tr(y - 0.2, 3.4, 3.8, 2.4, -9); g.ink(COL.bone, PAT.BONE).cyl(0.5, 0.05, 3.2, 7, 0, y, -9);
  // 대형 해골 뱃머리와 척추
  g.at(0, 9.0, 27.2, 0.16, 0, 0, 5.0, () => g.raw(skullRaw())); g.ink(COL.bone, PAT.BONE); g.mirror(() => g.tube([[2.0, 12.6, 27], [4.6, 15.4, 26], [6.4, 18.6, 23.5], [6.2, 21.6, 20.5]], (k) => 0.85 * (1 - k) + 0.1, 7)); for (let i = 0; i < 7; i++) g.sphere(1.15 - i * 0.05, 0, 8.2 - i * 0.18, 22.5 - i * 2.4, 1.2, 0.8, 0.9, 8, 6);
  mast(g, 0, 5, 9.5, 24, 0.62, COL.gwoodD); sail(g, 0, 13, 10.3, 17, 14, { tear: 0.62, col: '#7f8a88', seed: 41, rows: 7, cols: 11, bulge: 3.0, sway: 0.22 }); mast(g, 0, 5, 0.5, 20, 0.52, COL.gwoodD); sail(g, 0, 12.5, 1.2, 13.5, 11, { tear: 0.78, col: '#6d7a7c', seed: 47, rows: 6, cols: 9, bulge: 2.4, sway: 0.2 });
  flag(g, 0, 28.0, 9.4, 9, 3.4, '#5c1c2a', { tri: true, flame: 0.35, sway: 0.9 }); g.mirror(() => { lantern(g, 6.4, 13.2, -23.5, 2.2, G); g.ink(COL.gwoodD).tube([[6, 8, -22], [6.6, 14.8, -23.0], [6.4, 15.0, -23.5]], 0.2, 5); lantern(g, 9.0, 9.5, 15.5, 1.7, G); g.ink(COL.gwoodD).tube([[6.6, 6.2, 14.5], [8.6, 11.0, 15.2], [9.0, 11.0, 15.5]], 0.16, 5); }); return g.build();
}
