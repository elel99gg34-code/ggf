// 무늬(패턴)와 질감(텍스처) 타일을 코드로 그린다. 그림 파일을 쓰지 않으니 색을 자유롭게 바꿀 수 있다.
import { clamp, makeCanvas, rng } from './util.js';
import { darken, lighten, mix, parseColor } from './color.js';
import { shapePath } from './shapes.js';

// ── 무늬: draw(g, size, fg, bg2) — 바탕은 이미 칠해져 있다 ──────────────────
const P = (g, d) => g.fill(new Path2D(d));
const at = (g, x, y, fn) => { g.save(); g.translate(x, y); fn(); g.restore(); };
/** 타일 경계를 넘는 조각이 반대편에서 이어지도록 9번 그린다 */
const wrap = (g, s, x, y, fn) => { for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) at(g, x + ox, y + oy, fn); };
const dotAt = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

export const PATTERNS = {
  dots: { name: '물방울', size: 24, draw: (g, s) => { dotAt(g, s / 4, s / 4, s * 0.13); dotAt(g, s * 0.75, s * 0.75, s * 0.13); } },
  bigdots: { name: '큰 물방울', size: 40, draw: (g, s) => { dotAt(g, s / 4, s / 4, s * 0.2); dotAt(g, s * 0.75, s * 0.75, s * 0.2); } },
  halftone: { name: '하프톤', size: 48, draw: (g, s) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) dotAt(g, (x + (y % 2 ? 0.75 : 0.25)) * (s / 8), (y + 0.5) * (s / 8), (s / 8) * (0.14 + 0.36 * Math.abs(Math.sin((y / 8) * Math.PI)))); } },
  grid: { name: '모눈', size: 24, draw: (g, s) => { g.fillRect(0, 0, s, s * 0.06); g.fillRect(0, 0, s * 0.06, s); } },
  hlines: { name: '가로줄', size: 20, draw: (g, s) => g.fillRect(0, 0, s, s * 0.4) },
  vlines: { name: '세로줄', size: 20, draw: (g, s) => g.fillRect(0, 0, s * 0.4, s) },
  thin: { name: '가는 빗금', size: 14, draw: (g, s) => { g.lineWidth = s * 0.14; g.beginPath(); for (const o of [-s, 0, s]) { g.moveTo(o - 2, s + 2); g.lineTo(o + s + 2, -2); } g.stroke(); } },
  diag: { name: '빗금', size: 28, draw: (g, s) => { g.lineWidth = s * 0.354; g.beginPath(); for (const o of [-s, 0, s]) { g.moveTo(o - s * 0.2, s * 1.2); g.lineTo(o + s * 1.2, -s * 0.2); } g.stroke(); } },
  cross: { name: '격자 빗금', size: 22, draw: (g, s) => { g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(-1, -1); g.lineTo(s + 1, s + 1); g.moveTo(-1, s + 1); g.lineTo(s + 1, -1); g.stroke(); } },
  check: { name: '바둑판', size: 32, draw: (g, s) => { g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); } },
  gingham: { name: '깅엄 체크', size: 36, draw: (g, s) => { g.globalAlpha *= 0.45; g.fillRect(0, 0, s / 2, s); g.fillRect(0, 0, s, s / 2); } },
  tartan: { name: '타탄 체크', size: 64, draw: (g, s) => { g.globalAlpha *= 0.32; for (const [a, b] of [[0, 0.32], [0.42, 0.05], [0.56, 0.3], [0.92, 0.04]]) { g.fillRect(s * a, 0, s * b, s); g.fillRect(0, s * a, s, s * b); } } },
  zigzag: { name: '지그재그', size: 28, draw: (g, s) => { g.lineWidth = s * 0.2; g.beginPath(); for (const o of [-0.5, 0.0, 0.5, 1]) { g.moveTo(-s * 0.25, s * (o + 0.25)); for (let i = 0; i <= 3; i++) g.lineTo(s * (i * 0.5), s * (o + (i % 2 ? 0.0 : 0.25) + 0.12)); } g.stroke(); } },
  waves: { name: '물결', size: 36, draw: (g, s) => { g.lineWidth = s * 0.1; for (const o of [0.25, 0.75]) { g.beginPath(); for (let x = -2; x <= s + 2; x++) g.lineTo(x, s * o + Math.sin((x / s) * Math.PI * 2) * s * 0.1); g.stroke(); } } },
  scales: { name: '비늘', size: 40, draw: (g, s) => { g.lineWidth = s * 0.05; for (const [x, y] of [[0, 0], [s, 0], [s / 2, s / 2], [0, s], [s, s], [s / 2, -s / 2], [-s / 2, s / 2], [s * 1.5, s / 2]]) for (const r of [0.48, 0.32, 0.16]) { g.beginPath(); g.arc(x, y, s * r, 0, Math.PI); g.stroke(); } } },
  tri: { name: '삼각형', size: 32, draw: (g, s) => { P(g, `M0 ${s / 2}L${s / 4} 0L${s / 2} ${s / 2}Z`); P(g, `M${s / 2} ${s}L${s * 0.75} ${s / 2}L${s} ${s}Z`); } },
  diamonds: { name: '다이아', size: 30, draw: (g, s) => P(g, `M${s / 2} 0L${s} ${s / 2}L${s / 2} ${s}L0 ${s / 2}Z`) },
  honey: { name: '벌집', size: 52, draw: (g, s) => { g.lineWidth = s * 0.06; const h = s; const a = s / 2; g.beginPath(); for (const [ox, oy] of [[0, 0], [a, h * 0.5], [-a, h * 0.5], [0, h], [s, 0], [s, h]]) { g.moveTo(ox + a, oy); g.lineTo(ox + a, oy + h * 0.0); g.moveTo(ox, oy - h * 0.17); g.lineTo(ox, oy + h * 0.17); g.lineTo(ox + a, oy + h * 0.33); g.moveTo(ox, oy + h * 0.17); g.lineTo(ox - a, oy + h * 0.33); } g.stroke(); } },
  bricks: { name: '벽돌', size: 44, draw: (g, s) => { const t = s * 0.06; g.fillRect(0, 0, s, t); g.fillRect(0, s / 2, s, t); g.fillRect(0, 0, t, s / 2); g.fillRect(s / 2, s / 2, t, s / 2); } },
  plus: { name: '더하기', size: 30, draw: (g, s) => { for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) { g.fillRect(s * (x - 0.13), s * (y - 0.035), s * 0.26, s * 0.07); g.fillRect(s * (x - 0.035), s * (y - 0.13), s * 0.07, s * 0.26); } } },
  stars: { name: '별', size: 48, draw: (g, s) => { for (const [x, y, k] of [[0.06, 0.06, 0.36], [0.58, 0.56, 0.3]]) at(g, s * x, s * y, () => P(g, shapePath('star', s * k, s * k))); } },
  hearts: { name: '하트', size: 46, draw: (g, s) => { for (const [x, y, k] of [[0.06, 0.08, 0.36], [0.56, 0.56, 0.36]]) at(g, s * x, s * y, () => P(g, shapePath('heart', s * k, s * k * 0.9))); } },
  flowers: { name: '꽃', size: 60, draw: (g, s) => { for (const [x, y] of [[0.04, 0.04], [0.54, 0.54]]) at(g, s * x, s * y, () => P(g, shapePath('daisy', s * 0.4, s * 0.4, { n: 6 }))); } },
  confetti: { name: '색종이', size: 96, draw: (g, s, fg, bg2) => { const r = rng(5); const cs = [fg, bg2, mix(fg, bg2, 0.5)]; for (let i = 0; i < 26; i++) { g.fillStyle = cs[i % 3]; const x = r() * s; const y = r() * s; const a = r() * 3; wrap(g, s, x, y, () => { g.rotate(a); g.fillRect(-4, -1.6, 8, 3.2); }); } } },
  memphis: { name: '멤피스', size: 120, draw: (g, s, fg, bg2) => { const r = rng(9); g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 16; i++) { g.fillStyle = g.strokeStyle = i % 2 ? fg : bg2; const x = r() * s; const y = r() * s; const a = r() * 6; const k = i % 4; wrap(g, s, x, y, () => { g.rotate(a); if (k === 0) P(g, 'M-7 6L0 -7L7 6Z'); else if (k === 1) { g.beginPath(); g.arc(0, 0, 6, 0, 7); g.stroke(); } else if (k === 2) { g.beginPath(); g.moveTo(-12, 0); g.lineTo(-6, -6); g.lineTo(0, 0); g.lineTo(6, -6); g.lineTo(12, 0); g.stroke(); } else dotAt(g, 0, 0, 3.5); }); } } },
  terrazzo: { name: '테라조', size: 128, draw: (g, s, fg, bg2) => { const r = rng(21); for (let i = 0; i < 34; i++) { g.fillStyle = [fg, bg2, mix(fg, '#ffffff', 0.5), mix(fg, '#000000', 0.4)][i % 4]; const x = r() * s; const y = r() * s; const k = 4 + r() * 9; const pts = Array.from({ length: 5 }, (_, j) => { const a = j * 1.256 + r() * 0.8; const q = k * (0.5 + r() * 0.5); return `${Math.cos(a) * q} ${Math.sin(a) * q}`; }); wrap(g, s, x, y, () => P(g, `M${pts.join('L')}Z`)); } } },
  leopard: { name: '표범', size: 110, draw: (g, s, fg, bg2) => { const r = rng(33); for (let i = 0; i < 20; i++) { const x = ((i % 5) + 0.5 + r() * 0.5) * (s / 5); const y = (Math.floor(i / 5) + 0.5 + r() * 0.5) * (s / 4); const a = r() * 6; const k = s * 0.055 * (0.8 + r() * 0.5); wrap(g, s, x, y, () => { g.rotate(a); g.fillStyle = bg2; g.beginPath(); g.ellipse(0, 0, k * 1.1, k * 0.8, 0, 0, 7); g.fill(); g.strokeStyle = fg; g.lineWidth = k * 0.62; g.lineCap = 'round'; for (const [p, q] of [[0.2, 1.9], [2.5, 3.9], [4.5, 5.8]]) { g.beginPath(); g.ellipse(0, 0, k * 1.3, k, 0, p, q); g.stroke(); } }); } } },
  camo: { name: '카모', size: 160, draw: (g, s, fg, bg2) => { const r = rng(44); [fg, bg2, mix(fg, '#000000', 0.45)].forEach((c) => { g.fillStyle = c; for (let i = 0; i < 6; i++) { const x = r() * s; const y = r() * s; const seed = 1 + Math.floor(r() * 90); const w = s * (0.24 + r() * 0.2); wrap(g, s, x, y, () => P(g, shapePath('blob', w, w * 0.62, { seed }))); } }); } },
  rays: { name: '햇살', size: 0, full: true, draw: (g, w, fg, _b, h = w) => { const R = Math.hypot(w, h); const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, R, a, a + Math.PI / n); g.fill(); } } },
};

const tiles = new Map();
/** 패턴 타일 캔버스. k 는 크기 배율, res 는 화면 배율(선명도) */
export function patternTile(id, fg, bg, k = 1, res = 1, bg2) {
  const def = PATTERNS[id] || PATTERNS.dots;
  const size = Math.max(4, Math.round((def.size || 64) * k * res));
  const key = `p|${id}|${fg}|${bg}|${bg2 || ''}|${size}`;
  if (tiles.has(key)) return tiles.get(key);
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  if (bg && parseColor(bg).a) { g.fillStyle = bg; g.fillRect(0, 0, size, size); }
  const s = def.size || 64;
  g.scale(size / s, size / s);
  g.fillStyle = g.strokeStyle = fg;
  def.draw(g, s, fg, bg2 || mix(fg, bg && parseColor(bg).a ? bg : '#ffffff', 0.55));
  remember(key, c);
  return c;
}
function remember(key, c) {
  if (tiles.size > 160) tiles.delete(tiles.keys().next().value);
  tiles.set(key, c);
}

// ── 질감: 잡음(노이즈)으로 만드는 512px 타일 ───────────────────────────────
const N = 512;
/** 이음매 없는 값 잡음 [0,1] */
function valueNoise(seed, cells) {
  const r = rng(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(N * N);
  const k = cells / N;
  for (let y = 0; y < N; y++) {
    const fy = y * k; const y0 = Math.floor(fy); let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells; const r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < N; x++) {
      const fx = x * k; const x0 = Math.floor(fx); let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
      const a = x0 % cells; const b = (x0 + 1) % cells;
      out[y * N + x] = (g[r0 + a] * (1 - tx) + g[r0 + b] * tx) * (1 - ty) + (g[r1 + a] * (1 - tx) + g[r1 + b] * tx) * ty;
    }
  }
  return out;
}
const fields = new Map();
function fbm(seed, cells, octaves = 4, gain = 0.5) {
  const key = `${seed}|${cells}|${octaves}|${gain}`;
  if (fields.has(key)) return fields.get(key);
  const out = new Float32Array(N * N);
  let amp = 1; let sum = 0; let c = cells;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(seed + o * 17, Math.min(c, N));
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    sum += amp; amp *= gain; c *= 2;
  }
  let lo = Infinity; let hi = -Infinity;
  for (let i = 0; i < out.length; i++) { out[i] /= sum; if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  if (fields.size > 24) fields.delete(fields.keys().next().value);
  fields.set(key, out);
  return out;
}
const ramp = (stops) => {
  const s = stops.map(([o, c]) => [o, parseColor(c)]);
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let j = 0;
    while (j < s.length - 2 && t > s[j + 1][0]) j++;
    const [o0, a] = s[j]; const [o1, b] = s[j + 1];
    const k = clamp((t - o0) / (o1 - o0 || 1), 0, 1);
    lut.set([a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k, (a.a + (b.a - a.a) * k) * 255], i * 4);
  }
  return lut;
};
function paint(fn, stops) {
  const c = makeCanvas(N, N); const g = c.getContext('2d'); const img = g.createImageData(N, N); const d = img.data; const lut = ramp(stops);
  for (let i = 0; i < N * N; i++) { const v = clamp(Math.round(fn(i % N, (i / N) | 0, i) * 255), 0, 255) * 4; d[i * 4] = lut[v]; d[i * 4 + 1] = lut[v + 1]; d[i * 4 + 2] = lut[v + 2]; d[i * 4 + 3] = lut[v + 3]; }
  g.putImageData(img, 0, 0);
  return c;
}
const TAU = Math.PI * 2;
const tri = (v) => { const m = v - Math.floor(v); return m < 0.5 ? m * 2 : 2 - m * 2; };
const metal = (base) => [[0, darken(base, 0.62)], [0.28, darken(base, 0.25)], [0.5, base], [0.68, lighten(base, 0.55)], [0.8, lighten(base, 0.88)], [1, lighten(base, 0.2)]];

/** make(c1, c2) → 캔버스. c1, c2 는 사용자가 바꿀 수 있는 색 */
export const TEXTURES = {
  foil: { name: '금박', c: ['#e0a93a', '#fff3c4'], make: (a) => { const n = fbm(3, 5, 5, 0.55); const m = fbm(19, 24, 3); return paint((x, y, i) => tri(n[i] * 2.6 + m[i] * 0.35), metal(a)); } },
  silver: { name: '은박', c: ['#a9b2bd', '#ffffff'], make: (a) => { const n = fbm(8, 5, 5, 0.55); const m = fbm(29, 24, 3); return paint((x, y, i) => tri(n[i] * 2.4 + m[i] * 0.35), metal(a)); } },
  brushed: { name: '헤어라인 금속', c: ['#9aa3ad', '#e9edf1'], make: (a, b) => { const r = rng(4); const rows = Float32Array.from({ length: N }, () => r()); const n = fbm(5, 3, 2); return paint((x, y, i) => 0.25 + rows[y] * 0.28 + 0.4 * tri(x / N + 0.1) + n[i] * 0.16, [[0, darken(a, 0.35)], [0.5, a], [1, b]]); } },
  glitter: { name: '글리터', c: ['#e85d9c', '#fff0f8'], make: (a, b) => { const r = rng(6); const v = Float32Array.from({ length: N * N / 4 }, () => r()); return paint((x, y) => { const k = v[((y >> 1) * (N / 2) + (x >> 1)) % v.length]; return k > 0.93 ? 1 : k * 0.72; }, [[0, darken(a, 0.45)], [0.4, a], [0.72, lighten(a, 0.35)], [1, b]]); } },
  marble: { name: '대리석', c: ['#f4f2ee', '#7d7a78'], make: (a, b) => { const n = fbm(12, 4, 6, 0.55); return paint((x, y, i) => Math.abs(Math.sin((x / N) * TAU + n[i] * 9)) ** 0.22, [[0, b], [0.55, mix(a, b, 0.35)], [0.85, a], [1, lighten(a, 0.5)]]); } },
  wood: { name: '나무', c: ['#a8703c', '#5f3816'], make: (a, b) => { const n = fbm(7, 3, 3); const m = fbm(41, 64, 2); return paint((x, y, i) => 0.7 * tri((y / N) * 7 + n[i] * 3.2) + 0.3 * m[(i % N >> 3) + ((i / N) | 0) * N], [[0, b], [0.5, mix(a, b, 0.4)], [1, lighten(a, 0.15)]]); } },
  paper: { name: '종이', c: ['#f3ead8', '#cdbd9f'], make: (a, b) => { const n = fbm(15, 90, 3, 0.7); const m = fbm(16, 5, 3); return paint((x, y, i) => n[i] * 0.55 + m[i] * 0.45, [[0, mix(a, b, 0.7)], [0.4, mix(a, b, 0.22)], [1, lighten(a, 0.35)]]); } },
  chalk: { name: '분필', c: ['#ffffff', '#ffffff'], make: (a) => { const n = fbm(23, 170, 2, 0.8); const m = fbm(24, 9, 3); return paint((x, y, i) => n[i] * 0.72 + m[i] * 0.42, [[0, `${a.slice(0, 7)}00`], [0.34, `${a.slice(0, 7)}30`], [0.52, `${a.slice(0, 7)}e0`], [1, a]]); } },
  crayon: { name: '크레용', c: ['#ff7a3d', '#ff7a3d'], make: (a) => { const n = fbm(31, 128, 2, 0.8); const m = fbm(32, 14, 2); return paint((x, y, i) => n[(i + ((i / N) | 0) * 3) % (N * N)] * 0.8 + m[i] * 0.3, [[0, `${a.slice(0, 7)}10`], [0.3, `${a.slice(0, 7)}70`], [0.5, `${a.slice(0, 7)}f0`], [1, a]]); } },
  grunge: { name: '그런지', c: ['#2a2a2a', '#ffffff'], make: (a) => { const n = fbm(51, 10, 6, 0.72); return paint((x, y, i) => n[i], [[0, `${a.slice(0, 7)}00`], [0.3, `${a.slice(0, 7)}00`], [0.42, a], [1, a]]); } },
  // 도장·빈티지 효과가 글자를 갉아낼 때 쓰는 얼룩 (목록에는 보이지 않는다)
  specks: { name: '얼룩', hidden: true, c: ['#000000', '#000000'], make: () => { const n = fbm(57, 14, 6, 0.74); const m = fbm(58, 5, 3); return paint((x, y, i) => n[i] * 0.7 + m[i] * 0.3, [[0, '#000000'], [0.3, '#000000'], [0.4, '#00000000'], [0.66, '#00000000'], [0.72, '#00000090'], [1, '#000000c0']]); } },
  fire: { name: '불꽃', c: ['#ff4d00', '#ffe45c'], make: (a, b) => { const n = fbm(61, 5, 5, 0.55); return paint((x, y, i) => clamp(1.15 * n[i] + 0.35 * tri(y / N + 0.5) - 0.12, 0, 1), [[0, '#3a0500'], [0.28, '#a31300'], [0.52, a], [0.76, b], [1, '#fffbe0']]); } },
  ice: { name: '얼음', c: ['#7fd4f7', '#ffffff'], make: (a, b) => { const n = fbm(71, 6, 5, 0.6); return paint((x, y, i) => 1 - Math.abs(n[i] - 0.5) * 2.6, [[0, a], [0.5, lighten(a, 0.4)], [0.82, lighten(a, 0.72)], [0.95, b], [1, b]]); } },
  galaxy: { name: '은하수', c: ['#5b2a9d', '#ff7ac6'], make: (a, b) => { const n = fbm(81, 4, 5); const m = fbm(82, 6, 5); const c = paint((x, y, i) => n[i] * 0.8 + m[i] * 0.3, [[0, '#050316'], [0.38, darken(a, 0.55)], [0.62, a], [0.85, b], [1, '#ffe9f7']]); const g = c.getContext('2d'); const r = rng(5); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; dotAt(g, r() * N, r() * N, r() ** 5 * 2.6 + 0.5); } return c; } },
  lava: { name: '용암', c: ['#ff5a00', '#ffd34d'], make: (a, b) => { const n = fbm(91, 7, 5, 0.55); return paint((x, y, i) => Math.max(0, 1 - Math.abs(n[i] - 0.5) * 7), [[0, '#1d0f0c'], [0.25, '#4a160b'], [0.6, a], [1, b]]); } },
  water: { name: '물결 빛', c: ['#1690d4', '#e6fbff'], make: (a, b) => { const n = fbm(101, 9, 3, 0.45); const m = fbm(102, 14, 2, 0.4); return paint((x, y, i) => Math.max(1 - Math.abs(n[i] - 0.5) * 5, 1 - Math.abs(m[i] - 0.5) * 8, 0) * 0.85 + n[i] * 0.15, [[0, darken(a, 0.22)], [0.45, a], [0.8, lighten(a, 0.5)], [1, b]]); } },
  watercolor: { name: '수채화', c: ['#5aa9e6', '#f7a6c4'], make: (a, b) => { const n = fbm(111, 3, 4); const m = fbm(112, 40, 3); return paint((x, y, i) => n[i] * 0.86 + m[i] * 0.14, [[0, lighten(a, 0.1)], [0.35, lighten(a, 0.42)], [0.52, lighten(mix(a, b, 0.5), 0.5)], [0.72, lighten(b, 0.25)], [1, b]]); } },
  holo: { name: '홀로그램', c: ['#a0e9ff', '#ffc4f0'], make: () => { const n = fbm(121, 3, 3); return paint((x, y, i) => tri((x + y) / N + n[i] * 1.5), [[0, '#9be8ff'], [0.2, '#c8b6ff'], [0.4, '#ffc3ec'], [0.6, '#fff3b8'], [0.8, '#b6ffd8'], [1, '#9bd8ff']]); } },
  sand: { name: '모래', c: ['#e0bf87', '#b48a50'], make: (a, b) => { const r = rng(13); const n = fbm(131, 8, 3); return paint((x, y, i) => r() * 0.62 + n[i] * 0.42, [[0, darken(b, 0.15)], [0.35, b], [0.6, a], [1, lighten(a, 0.55)]]); } },
  denim: { name: '데님', c: ['#345a94', '#c9d8ee'], make: (a, b) => { const r = rng(14); const n = fbm(141, 6, 4); return paint((x, y, i) => ((x + y) % 6 < 2 ? 0.62 : 0.24) + r() * 0.2 + n[i] * 0.2, [[0, darken(a, 0.35)], [0.5, a], [1, b]]); } },
  stone: { name: '돌', c: ['#8d8a85', '#3d3b38'], make: (a, b) => { const n = fbm(151, 14, 6, 0.62); const m = fbm(152, 5, 3); return paint((x, y, i) => n[i] * 0.7 + m[i] * 0.34, [[0, b], [0.4, mix(a, b, 0.45)], [0.62, a], [1, lighten(a, 0.42)]]); } },
  crack: { name: '갈라짐', c: ['#d9c7a3', '#4b3a26'], make: (a, b) => { const n = fbm(161, 9, 4, 0.5); const m = fbm(162, 60, 2); return paint((x, y, i) => (Math.abs(n[i] - 0.5) < 0.012 ? 0 : 0.55 + m[i] * 0.45), [[0, b], [0.5, mix(a, b, 0.18)], [1, lighten(a, 0.25)]]); } },
  slime: { name: '점액', c: ['#7ddb2f', '#eaffb0'], make: (a, b) => { const n = fbm(171, 8, 2, 0.3); return paint((x, y, i) => tri(n[i] * 1.8), [[0, darken(a, 0.45)], [0.4, a], [0.8, lighten(a, 0.3)], [0.93, b], [1, '#ffffff']]); } },
};
export function textureTile(id, c1, c2) {
  const def = TEXTURES[id] || TEXTURES.paper;
  const a = c1 || def.c[0]; const b = c2 || def.c[1];
  const key = `t|${id}|${a}|${b}`;
  if (!tiles.has(key)) remember(key, def.make(a, b));
  return tiles.get(key);
}
