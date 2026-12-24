// 도형 → SVG 경로 문자열.  기본 요소·사진 프레임·말풍선·글자 배경이 모두 이 파일을 쓴다.
import { clamp, rng } from './util.js';

const f = (v) => Math.round(v * 100) / 100;
const pt = (x, y) => `${f(x)} ${f(y)}`;

/** 꼭짓점 목록 → 경로. r 이 있으면 모서리를 둥글린다 */
export function poly(pts, r = 0) {
  if (!r) return `M${pts.map((p) => pt(p[0], p[1])).join('L')}Z`;
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i + n - 1) % n];
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    const l1 = Math.hypot(px - x, py - y) || 1;
    const l2 = Math.hypot(nx - x, ny - y) || 1;
    const k1 = Math.min(r, l1 / 2) / l1;
    const k2 = Math.min(r, l2 / 2) / l2;
    d += `${i ? 'L' : 'M'}${pt(x + (px - x) * k1, y + (py - y) * k1)}Q${pt(x, y)} ${pt(x + (nx - x) * k2, y + (ny - y) * k2)}`;
  }
  return `${d}Z`;
}

/** 점들을 부드럽게 잇는 곡선 (Catmull-Rom → 베지에) */
export function smooth(pts, closed = false, tension = 1) {
  const n = pts.length;
  if (n < 2) return '';
  if (n === 2 && !closed) return `M${pt(...pts[0])}L${pt(...pts[1])}`;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let d = `M${pt(...pts[0])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1); const p1 = at(i); const p2 = at(i + 1); const p3 = at(i + 2);
    const k = tension / 6;
    d += `C${pt(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)} ${pt(p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)} ${pt(p2[0], p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

// ── 0~1 로 정규화한 경로를 상자 크기에 맞추기 ────────────────────────────────
function tokenize(d) {
  const out = [];
  for (const m of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) out.push([m[1], (m[2].match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number)]);
  return out;
}
function bezierPoints(cmds) {
  const pts = [];
  let x = 0; let y = 0;
  for (const [c, a] of cmds) {
    if (c === 'M' || c === 'L') for (let i = 0; i < a.length; i += 2) { x = a[i]; y = a[i + 1]; pts.push([x, y]); }
    const deg = c === 'C' ? 3 : c === 'Q' ? 2 : 0;
    if (!deg) continue;
    for (let i = 0; i < a.length; i += deg * 2) {
      for (let s = 1; s <= 16; s++) {
        const t = s / 16; const u = 1 - t;
        const g = (o) => (deg === 3
          ? u ** 3 * (o ? y : x) + 3 * u * u * t * a[i + o] + 3 * u * t * t * a[i + 2 + o] + t ** 3 * a[i + 4 + o]
          : u * u * (o ? y : x) + 2 * u * t * a[i + o] + t * t * a[i + 2 + o]);
        pts.push([g(0), g(1)]);
      }
      x = a[i + deg * 2 - 2]; y = a[i + deg * 2 - 1];
    }
  }
  return pts;
}
/** 경로(M L C Q Z, 절대좌표)를 상자에 꽉 차게 맞추는 함수를 만든다 */
export function unit(d, box) {
  const cmds = tokenize(d);
  let b = box;
  if (!b) {
    const pts = bezierPoints(cmds);
    const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
    b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const [x0, y0, x1, y1] = b;
  const fit = (w, h) => cmds.map(([c, a]) => c + a.map((v, i) => f(i % 2 ? ((v - y0) / (y1 - y0)) * h : ((v - x0) / (x1 - x0)) * w)).join(' ')).join('');
  fit.box = b;
  fit.ratio = (x1 - x0) / (y1 - y0);
  return fit;
}
const memo = new Map();
const unitOnce = (key, make, box) => {
  if (!memo.has(key)) memo.set(key, unit(make(), box));
  return memo.get(key);
};
/** 반지름 100 짜리 원 둘레의 점들 (좌표를 소수 둘째 자리로 줄여도 모양이 뭉개지지 않게 크게 잡는다) */
const polar = (n, fn, start = -Math.PI / 2) => Array.from({ length: n }, (_, i) => {
  const a = start + (i / n) * Math.PI * 2;
  const r = fn(i, a) * 100;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

export const ellipsePath = (x, y, w, h) =>
  `M${pt(x, y + h / 2)}A${pt(w / 2, h / 2)} 0 1 1 ${pt(x + w, y + h / 2)}A${pt(w / 2, h / 2)} 0 1 1 ${pt(x, y + h / 2)}Z`;
const ellipseHole = (x, y, w, h) =>
  `M${pt(x, y + h / 2)}A${pt(w / 2, h / 2)} 0 1 0 ${pt(x + w, y + h / 2)}A${pt(w / 2, h / 2)} 0 1 0 ${pt(x, y + h / 2)}Z`;
export function roundRect(x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  if (k <= 0.01) return `M${pt(x, y)}L${pt(x + w, y)}L${pt(x + w, y + h)}L${pt(x, y + h)}Z`;
  const a = `A${pt(k, k)} 0 0 1 `;
  return `M${pt(x + k, y)}L${pt(x + w - k, y)}${a}${pt(x + w, y + k)}L${pt(x + w, y + h - k)}${a}${pt(x + w - k, y + h)}L${pt(x + k, y + h)}${a}${pt(x, y + h - k)}L${pt(x, y + k)}${a}${pt(x + k, y)}Z`;
}

const arcPoint = (w, h, a, k = 1) => [w / 2 + Math.cos(a) * (w / 2) * k, h / 2 + Math.sin(a) * (h / 2) * k];
function pie(w, h, a0, a1, inner = 0) {
  const r0 = ((a0 - 90) * Math.PI) / 180;
  const r1 = ((a1 - 90) * Math.PI) / 180;
  const big = a1 - a0 > 180 ? 1 : 0;
  const p0 = arcPoint(w, h, r0); const p1 = arcPoint(w, h, r1);
  if (!inner) return `M${pt(w / 2, h / 2)}L${pt(...p0)}A${pt(w / 2, h / 2)} 0 ${big} 1 ${pt(...p1)}Z`;
  const q0 = arcPoint(w, h, r0, inner); const q1 = arcPoint(w, h, r1, inner);
  return `M${pt(...p0)}A${pt(w / 2, h / 2)} 0 ${big} 1 ${pt(...p1)}L${pt(...q1)}A${pt((w / 2) * inner, (h / 2) * inner)} 0 ${big} 0 ${pt(...q0)}Z`;
}

const starPts = (n, inner) => polar(n * 2, (i) => (i % 2 ? inner : 1));
function starPath(w, h, n, inner, r = 0) {
  const pts = starPts(n, inner);
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  const sx = w / (Math.max(...xs) - x0); const sy = h / (Math.max(...ys) - y0);
  return poly(pts.map((p) => [(p[0] - x0) * sx, (p[1] - y0) * sy]), r * Math.min(w, h));
}
function polyPath(w, h, n, r = 0) {
  const start = n % 2 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / n;
  const pts = polar(n, () => 1, start);
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  const sx = w / (Math.max(...xs) - x0); const sy = h / (Math.max(...ys) - y0);
  return poly(pts.map((p) => [(p[0] - x0) * sx, (p[1] - y0) * sy]), r * Math.min(w, h) * 0.5);
}

function superellipse() {
  const e = 2 / 4.6;
  return smooth(Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2; const c = Math.cos(a); const q = Math.sin(a);
    return [Math.sign(c) * Math.abs(c) ** e * 100, Math.sign(q) * Math.abs(q) ** e * 100];
  }), true);
}
function blobPath(seed) {
  const r = rng(seed * 7919 + 13);
  const n = 7;
  return smooth(polar(n, () => 0.72 + r() * 0.42, r() * 6), true);
}
function flowerPath(n, depth) {
  return smooth(polar(n * 8, (i) => 1 - depth * (1 - Math.abs(Math.sin((i / 8) * Math.PI)))), true, 0.9);
}
function scallopPath(n) {
  // 바깥으로 볼록한 반원 n 개
  const pts = polar(n, () => 1);
  let d = `M${pt(...pts[0])}`;
  for (let i = 0; i < n; i++) {
    const a = pts[i]; const b = pts[(i + 1) % n];
    const mx = (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2;
    const k = (Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.62) / Math.hypot(mx, my);
    d += `C${pt(a[0] + mx * k, a[1] + my * k)} ${pt(b[0] + mx * k, b[1] + my * k)} ${pt(...b)}`;
  }
  return `${d}Z`;
}
function gearPath(n, depth) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = (Math.PI * 2) / n;
    for (const [k, r] of [[-0.3, 1 - depth], [-0.2, 1], [0.2, 1], [0.3, 1 - depth]]) pts.push([Math.cos(a + s * k) * r * 100, Math.sin(a + s * k) * r * 100]);
  }
  return poly(pts);
}

/** 꼬리 달린 말풍선: 몸통은 위쪽, 꼬리는 아래쪽에 들어간다 */
function bubblePath(w, h, { r = 0.35, tail = 0.25, th = 0.2, tw = 0.16, lean = -0.5 }) {
  const bh = h * (1 - th);
  const k = Math.min(r * Math.min(w, bh), w / 2, bh / 2);
  const half = (tw * Math.min(w, h * 1.6)) / 2;
  const cx = clamp(tail * w, k + half, w - k - half);
  const tip = clamp(cx + lean * half * 3, 0, w);
  const a = `A${pt(k, k)} 0 0 1 `;
  return `M${pt(k, 0)}L${pt(w - k, 0)}${a}${pt(w, k)}L${pt(w, bh - k)}${a}${pt(w - k, bh)}L${pt(cx + half, bh)}L${pt(tip, h)}L${pt(cx - half, bh)}L${pt(k, bh)}${a}${pt(0, bh - k)}L${pt(0, k)}${a}${pt(k, 0)}Z`;
}
function ovalBubble(w, h, { tail = 0.25, th = 0.18 }) {
  const bh = h * (1 - th);
  const mid = Math.PI - tail * Math.PI;
  const on = (a) => [w / 2 + Math.cos(a) * (w / 2), bh / 2 + Math.sin(a) * (bh / 2)];
  const p0 = on(mid - 0.2); const p1 = on(mid + 0.2);
  return `M${pt(...p0)}A${pt(w / 2, bh / 2)} 0 1 0 ${pt(...p1)}L${pt(clamp(tail * w - w * 0.04, 0, w), h)}Z`;
}

const CLOUD = 'M24 82C10 82 0 73 0 60C0 49 8 40 19 38C20 20 34 8 51 8C66 8 78 17 82 31C93 32 100 41 100 54C100 70 90 82 75 82Z';

const blockArrow = (w, h, { head = 0.42, shaft = 0.5 }) => {
  const hl = Math.min(head * h * 1.2, w * 0.9);
  const t = (h * (1 - shaft)) / 2;
  return [[0, t], [w - hl, t], [w - hl, 0], [w, h / 2], [w - hl, h], [w - hl, h - t], [0, h - t]];
};

/**
 * 도형 목록. path(w, h, p) 는 경로 문자열을 돌려주고,
 * extra(w, h, p) 가 있으면 색을 어둡게(shade<0)·밝게(shade>0) 덧그릴 조각을 돌려준다.
 */
export const SHAPES = {
  rect: { name: '사각형', p: { r: 0 }, params: ['r'], path: (w, h, p) => roundRect(0, 0, w, h, (p.r || 0) * Math.min(w, h) * 0.5) },
  ellipse: { name: '원', path: (w, h) => ellipsePath(0, 0, w, h) },
  squircle: { name: '스퀘어클', path: (w, h) => unitOnce('squircle', superellipse)(w, h) },
  triangle: { name: '삼각형', p: { r: 0, ax: 0.5 }, params: ['r', 'ax'], ratio: 1.15, path: (w, h, p) => poly([[w * (p.ax ?? 0.5), 0], [w, h], [0, h]], (p.r || 0) * Math.min(w, h) * 0.5) },
  rtriangle: { name: '직각삼각형', p: { r: 0 }, params: ['r'], path: (w, h, p) => poly([[0, 0], [w, h], [0, h]], (p.r || 0) * Math.min(w, h) * 0.5) },
  diamond: { name: '마름모', p: { r: 0 }, params: ['r'], path: (w, h, p) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], (p.r || 0) * Math.min(w, h) * 0.5) },
  para: { name: '평행사변형', p: { k: 0.25, r: 0 }, params: ['k', 'r'], ratio: 1.5, path: (w, h, p) => poly([[w * p.k, 0], [w, 0], [w * (1 - p.k), h], [0, h]], (p.r || 0) * Math.min(w, h) * 0.5) },
  trapezoid: { name: '사다리꼴', p: { k: 0.22, r: 0 }, params: ['k', 'r'], ratio: 1.5, path: (w, h, p) => poly([[w * p.k, 0], [w * (1 - p.k), 0], [w, h], [0, h]], (p.r || 0) * Math.min(w, h) * 0.5) },
  poly: { name: '다각형', p: { n: 6, r: 0 }, params: ['n', 'r'], path: (w, h, p) => polyPath(w, h, Math.round(p.n), p.r || 0) },
  star: { name: '별', p: { n: 5, k: 0.42, r: 0 }, params: ['n', 'k', 'r'], path: (w, h, p) => starPath(w, h, Math.round(p.n), p.k, (p.r || 0) * 0.3) },
  sparkle: { name: '반짝', p: { k: 0.14 }, params: ['k'], ratio: 0.8, path: (w, h, p) => {
    const cx = w / 2; const cy = h / 2; const a = w * p.k * 0.5; const b = h * p.k * 0.5;
    return `M${pt(cx, 0)}Q${pt(cx + a * 0.6, cy - b * 0.6)} ${pt(w, cy)}Q${pt(cx + a * 0.6, cy + b * 0.6)} ${pt(cx, h)}Q${pt(cx - a * 0.6, cy + b * 0.6)} ${pt(0, cy)}Q${pt(cx - a * 0.6, cy - b * 0.6)} ${pt(cx, 0)}Z`;
  } },
  half: { name: '반원', ratio: 2, path: (w, h) => `M0 ${f(h)}A${pt(w / 2, h)} 0 0 1 ${pt(w, h)}Z` },
  quarter: { name: '사분원', path: (w, h) => `M0 0A${pt(w, h)} 0 0 1 ${pt(w, h)}L0 ${f(h)}Z` },
  pie: { name: '파이', p: { a: 270 }, params: ['a'], path: (w, h, p) => pie(w, h, 0, clamp(p.a, 1, 359.9)) },
  ring: { name: '고리', p: { k: 0.6 }, params: ['k'], rule: 'evenodd', path: (w, h, p) => ellipsePath(0, 0, w, h) + ellipseHole((w * (1 - p.k)) / 2, (h * (1 - p.k)) / 2, w * p.k, h * p.k) },
  arcband: { name: '반고리', p: { a: 180, k: 0.62 }, params: ['a', 'k'], ratio: 1, path: (w, h, p) => pie(w, h, -p.a / 2, Math.min(p.a / 2, -p.a / 2 + 359.9), p.k) },
  cross: { name: '십자', p: { k: 0.34, r: 0 }, params: ['k', 'r'], path: (w, h, p) => {
    const a = w * (0.5 - p.k / 2); const b = w * (0.5 + p.k / 2); const c = h * (0.5 - p.k / 2); const d = h * (0.5 + p.k / 2);
    return poly([[a, 0], [b, 0], [b, c], [w, c], [w, d], [b, d], [b, h], [a, h], [a, d], [0, d], [0, c], [a, c]], (p.r || 0) * Math.min(w, h) * 0.2);
  } },
  heart: { name: '하트', ratio: 1.1, path: (w, h) => unitOnce('heart', () => 'M50 90C18 66 2 48 2 28C2 12 14 2 28 2C38 2 46 8 50 17C54 8 62 2 72 2C86 2 98 12 98 28C98 48 82 66 50 90Z')(w, h) },
  moon: { name: '초승달', ratio: 0.82, path: (w, h) => unitOnce('moon', () => 'M66 3C62 1 57 0 50 0C22 0 0 22 0 50C0 78 22 100 50 100C60 100 70 97 78 92C52 92 32 73 32 48C32 28 46 10 66 3Z')(w, h) },
  cloud: { name: '구름', ratio: 1.45, path: (w, h) => unitOnce('cloud', () => CLOUD)(w, h) },
  drop: { name: '물방울', ratio: 0.72, path: (w, h) => unitOnce('drop', () => 'M50 0C50 0 92 48 92 68C92 88 74 102 50 102C26 102 8 88 8 68C8 48 50 0 50 0Z')(w, h) },
  bolt: { name: '번개', ratio: 0.62, path: (w, h) => unitOnce('bolt', () => 'M62 0L8 56L42 56L30 100L88 38L52 38Z')(w, h) },
  leaf: { name: '나뭇잎', path: (w, h) => unitOnce('leaf', () => 'M0 100C-6 40 30 0 100 0C100 66 62 106 0 100Z')(w, h),
    extra: (w, h) => [{ d: `M${pt(w * 0.03, h * 0.97)}Q${pt(w * 0.4, h * 0.55)} ${pt(w * 0.78, h * 0.22)}`, stroke: 0.025, shade: -0.25 }] },
  flower: { name: '꽃', p: { n: 6, k: 0.3 }, params: ['n', 'k'], path: (w, h, p) => unitOnce(`flower${Math.round(p.n)}-${p.k}`, () => flowerPath(Math.round(p.n), p.k))(w, h) },
  daisy: { name: '데이지', p: { n: 8 }, params: ['n'], path: (w, h, p) => petals(w, h, Math.round(p.n)),
    extra: (w, h) => [{ d: ellipsePath(w * 0.36, h * 0.36, w * 0.28, h * 0.28), color: '#ffc93c' }] },
  gear: { name: '톱니바퀴', p: { n: 8, k: 0.24 }, params: ['n', 'k'], rule: 'evenodd', path: (w, h, p) => unitOnce(`gear${Math.round(p.n)}-${p.k}`, () => gearPath(Math.round(p.n), p.k))(w, h) + ellipseHole(w * 0.34, h * 0.34, w * 0.32, h * 0.32) },
  sun: { name: '해', p: { n: 12 }, params: ['n'], path: (w, h, p) => {
    const n = Math.round(p.n); let d = ellipsePath(w * 0.22, h * 0.22, w * 0.56, h * 0.56);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2; const s = (Math.PI / n) * 0.42;
      d += poly([arcPoint(w, h, a - s, 0.68), arcPoint(w, h, a, 1), arcPoint(w, h, a + s, 0.68)]);
    }
    return d;
  } },
  egg: { name: '달걀', ratio: 0.78, path: (w, h) => unitOnce('egg', () => 'M50 0C76 0 98 36 98 62C98 86 78 100 50 100C22 100 2 86 2 62C2 36 24 0 50 0Z')(w, h) },
  lshape: { name: 'ㄴ자', p: { k: 0.34 }, params: ['k'], path: (w, h, p) => { const t = p.k * Math.min(w, h); return poly([[0, 0], [t, 0], [t, h - t], [w, h - t], [w, h], [0, h]]); } },
  frame: { name: '틀', p: { k: 0.12, r: 0 }, params: ['k', 'r'], rule: 'evenodd', path: (w, h, p) => {
    const t = p.k * Math.min(w, h); const r = (p.r || 0) * Math.min(w, h) * 0.5;
    return roundRect(0, 0, w, h, r) + roundRect(t, t, w - t * 2, h - t * 2, Math.max(0, r - t));
  } },
  stairs: { name: '계단', p: { n: 4 }, params: ['n'], path: (w, h, p) => {
    const n = Math.round(p.n); const pts = [[0, h]];
    for (let i = 0; i < n; i++) pts.push([(w * i) / n, h - (h * (i + 1)) / n], [(w * (i + 1)) / n, h - (h * (i + 1)) / n]);
    return poly([...pts, [w, h]]);
  } },
  wave: { name: '물결 띠', ratio: 2.4, path: (w, h) => `M0 ${f(h * 0.22)}C${pt(w * 0.2, -h * 0.12)} ${pt(w * 0.32, -h * 0.02)} ${pt(w / 2, h * 0.2)}C${pt(w * 0.68, h * 0.42)} ${pt(w * 0.8, h * 0.4)} ${pt(w, h * 0.12)}L${pt(w, h * 0.78)}C${pt(w * 0.8, h * 1.12)} ${pt(w * 0.68, h * 1.02)} ${pt(w / 2, h * 0.8)}C${pt(w * 0.32, h * 0.58)} ${pt(w * 0.2, h * 0.6)} 0 ${f(h * 0.88)}Z` },
  blob: { name: '블롭', p: { seed: 1 }, params: ['seed'], path: (w, h, p) => unitOnce(`blob${p.seed}`, () => blobPath(p.seed))(w, h) },
  shield: { name: '방패', ratio: 0.85, path: (w, h) => unitOnce('shield', () => 'M50 0C64 9 82 13 96 13C98 52 88 84 50 104C12 84 2 52 4 13C18 13 36 9 50 0Z')(w, h) },
  house: { name: '집', path: (w, h) => poly([[w / 2, 0], [w, h * 0.42], [w * 0.88, h * 0.42], [w * 0.88, h], [w * 0.12, h], [w * 0.12, h * 0.42], [0, h * 0.42]]),
    extra: (w, h) => [{ d: roundRect(w * 0.4, h * 0.62, w * 0.2, h * 0.38, 0), shade: -0.28 }] },
  mountain: { name: '산', ratio: 1.6, path: (w, h) => poly([[0, h], [w * 0.34, h * 0.12], [w * 0.52, h * 0.5], [w * 0.68, h * 0.28], [w, h]]),
    extra: (w, h) => [{ d: poly([[w * 0.34, h * 0.12], [w * 0.434, h * 0.32], [w * 0.37, h * 0.4], [w * 0.32, h * 0.33], [w * 0.258, h * 0.33]]), shade: 0.75 }] },
  hourglass: { name: '모래시계', ratio: 0.75, path: (w, h) => poly([[0, 0], [w, 0], [w / 2, h / 2], [w, h], [0, h], [w / 2, h / 2]]) },
  check: { name: '체크', ratio: 1.25, path: (w, h) => unitOnce('check', () => 'M0 52L16 36L38 58L84 10L100 26L38 90Z')(w, h) },
  xmark: { name: '엑스', p: { k: 0.24 }, params: ['k'], path: (w, h, p) => { const a = p.k; return poly([[w * a, 0], [w / 2, h * (0.5 - a)], [w * (1 - a), 0], [w, h * a], [w * (0.5 + a), h / 2], [w, h * (1 - a)], [w * (1 - a), h], [w / 2, h * (0.5 + a)], [w * a, h], [0, h * (1 - a)], [w * (0.5 - a), h / 2], [0, h * a]]); } },
  spade: { name: '스페이드', ratio: 0.9, path: (w, h) => unitOnce('spade', () => 'M50 0C62 18 98 38 98 62C98 76 88 84 76 84C68 84 61 80 56 74C57 86 61 94 68 100L32 100C39 94 43 86 44 74C39 80 32 84 24 84C12 84 2 76 2 62C2 38 38 18 50 0Z')(w, h) },
  club: { name: '클로버', path: (w, h) => unitOnce('club', () => 'M50 0C63 0 73 10 73 23C73 30 70 36 65 40C68 38 72 37 76 37C89 37 99 47 99 60C99 73 89 82 76 82C67 82 60 77 56 70C57 84 61 93 68 100L32 100C39 93 43 84 44 70C40 77 33 82 24 82C11 82 1 73 1 60C1 47 11 37 24 37C28 37 32 38 35 40C30 36 27 30 27 23C27 10 37 0 50 0Z')(w, h) },

  arrow: { name: '블록 화살표', p: { head: 0.42, shaft: 0.5 }, params: ['head', 'shaft'], ratio: 1.7, path: (w, h, p) => poly(blockArrow(w, h, p)) },
  arrow2: { name: '양쪽 화살표', p: { head: 0.38, shaft: 0.5 }, params: ['head', 'shaft'], ratio: 2, path: (w, h, p) => {
    const hl = Math.min(p.head * h * 1.2, w * 0.45); const t = (h * (1 - p.shaft)) / 2;
    return poly([[0, h / 2], [hl, 0], [hl, t], [w - hl, t], [w - hl, 0], [w, h / 2], [w - hl, h], [w - hl, h - t], [hl, h - t], [hl, h]]);
  } },
  arrowbent: { name: '꺾인 화살표', ratio: 1.1, path: (w, h) => {
    const t = Math.min(w, h) * 0.26; const hh = t * 1.15; const hl = t * 1.5; const cy = hh;
    return `M0 ${f(h)}L0 ${f(cy + t)}Q0 ${f(cy - t / 2)} ${f(t * 1.5)} ${f(cy - t / 2)}L${pt(w - hl, cy - t / 2)}L${pt(w - hl, 0)}L${pt(w, cy)}L${pt(w - hl, cy * 2)}L${pt(w - hl, cy + t / 2)}L${pt(t * 1.6, cy + t / 2)}Q${pt(t, cy + t / 2)} ${pt(t, cy + t * 1.1)}L${pt(t, h)}Z`;
  } },
  arrowturn: { name: 'U턴 화살표', ratio: 1, path: (w, h) => {
    const t = w * 0.2; const hw = w * 0.24; const x1 = w - hw; const hh = h * 0.3;
    return `M0 ${f(h)}L0 ${f(x1 / 2 + t / 2)}A${pt(x1 / 2 + t / 4, x1 / 2 + t / 2)} 0 0 1 ${pt(x1 + t / 2, x1 / 2 + t / 2)}L${pt(x1 + t / 2, h - hh)}L${pt(w, h - hh)}L${pt(x1, h)}L${pt(x1 - hw, h - hh)}L${pt(x1 - t / 2, h - hh)}L${pt(x1 - t / 2, x1 / 2 + t / 2)}A${pt(x1 / 2 - t * 0.75, x1 / 2 - t / 2)} 0 0 0 ${pt(t, x1 / 2 + t / 2)}L${pt(t, h)}Z`;
  } },
  arrowround: { name: '회전 화살표', path: (w, h) => {
    const a0 = -0.15 * Math.PI; const a1 = 1.45 * Math.PI; const inner = 0.58;
    const P = (a, k) => arcPoint(w * 0.8, h * 0.8, a, k).map((v, i) => v + (i ? h : w) * 0.1);
    const m = (1 + inner) / 2; const tip = a1 + 0.5;
    const R = (k) => pt(w * 0.4 * k, h * 0.4 * k);
    return `M${pt(...P(a0, 1))}A${R(1)} 0 1 1 ${pt(...P(a1, 1))}L${pt(...P(a1, 1.24))}L${pt(...P(tip, m))}L${pt(...P(a1, inner - 0.24))}L${pt(...P(a1, inner))}A${R(inner)} 0 1 0 ${pt(...P(a0, inner))}Z`;
  } },
  notched: { name: '홈 화살표', p: { head: 0.42, shaft: 0.5 }, params: ['head', 'shaft'], ratio: 1.7, path: (w, h, p) => { const a = blockArrow(w, h, p); return poly([...a, [h * 0.22, h / 2]]); } },
  chevron: { name: '갈매기표', p: { k: 0.4 }, params: ['k'], ratio: 0.8, path: (w, h, p) => { const k = w * p.k; return poly([[0, 0], [w - k, 0], [w, h / 2], [w - k, h], [0, h], [k, h / 2]]); } },
  chevron2: { name: '이중 갈매기표', ratio: 1.05, path: (w, h) => { const c = (x) => poly([[x, 0], [x + w * 0.22, 0], [x + w * 0.52, h / 2], [x + w * 0.22, h], [x, h], [x + w * 0.3, h / 2]]); return c(0) + c(w * 0.48); } },
  homeplate: { name: '오각 화살표', p: { k: 0.24 }, params: ['k'], ratio: 2.1, path: (w, h, p) => poly([[0, 0], [w * (1 - p.k), 0], [w, h / 2], [w * (1 - p.k), h], [0, h]]) },

  bubble: { name: '둥근 말풍선', p: { r: 0.35, tail: 0.25, th: 0.2, tw: 0.16, lean: -0.5 }, params: ['r', 'tail', 'th'], ratio: 1.45, path: bubblePath },
  bubbleoval: { name: '타원 말풍선', p: { tail: 0.25, th: 0.18 }, params: ['tail', 'th'], ratio: 1.35, path: ovalBubble },
  bubblethink: { name: '생각 말풍선', ratio: 1.3, path: (w, h) => unitOnce('cloud', () => CLOUD)(w, h * 0.78) + ellipsePath(w * 0.2, h * 0.79, w * 0.13, h * 0.12) + ellipsePath(w * 0.1, h * 0.92, w * 0.075, h * 0.08) },
  bubbleshout: { name: '외침 말풍선', ratio: 1.4, path: (w, h) => unitOnce('shout', () => {
    const r = rng(11); const n = 15; const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i / (n * 2)) * Math.PI * 2; let k = i % 2 ? 0.72 + r() * 0.05 : 0.95 + r() * 0.12;
      if (i === 18) k = 1.42;
      pts.push([Math.cos(a) * k * 1.35, Math.sin(a) * k]);
    }
    return `M${pts.map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L')}Z`;
  })(w, h) },
  bubblecloud: { name: '구름 말풍선', ratio: 1.3, path: (w, h) => `${unitOnce('cloud', () => CLOUD)(w, h * 0.84)}M${pt(w * 0.24, h * 0.78)}L${pt(w * 0.42, h * 0.8)}L${pt(w * 0.16, h)}Z` },
  chat: { name: '채팅 말풍선', p: { r: 0.6 }, params: ['r'], ratio: 1.9, path: (w, h, p) => {
    const k = Math.min(p.r * h * 0.5, w / 2, h / 2); const t = h * 0.16; const a = `A${pt(k, k)} 0 0 1 `;
    return `M${pt(t + k, 0)}L${pt(w - k, 0)}${a}${pt(w, k)}L${pt(w, h - k)}${a}${pt(w - k, h)}L${pt(t + k, h)}Q${pt(t + k * 0.5, h)} ${pt(t + k * 0.35, h * 0.95)}Q${pt(t * 0.7, h)} ${pt(0, h)}Q${pt(t, h * 0.9)} ${pt(t, h - k)}L${pt(t, k)}${a}${pt(t + k, 0)}Z`;
  } },
  tooltip: { name: '툴팁', p: { r: 0.25 }, params: ['r'], ratio: 1.9, path: (w, h, p) => bubblePath(w, h, { r: p.r, tail: 0.5, th: 0.16, tw: 0.2, lean: 0 }) },

  ribbon: { name: '리본', ratio: 3.6, path: (w, h) => poly([[w * 0.13, 0], [w * 0.87, 0], [w * 0.87, h * 0.76], [w * 0.13, h * 0.76]]),
    under: (w, h) => [
      { d: poly([[0, h * 0.24], [w * 0.22, h * 0.24], [w * 0.22, h], [0, h], [w * 0.06, h * 0.62]]), shade: -0.16 },
      { d: poly([[w, h * 0.24], [w * 0.78, h * 0.24], [w * 0.78, h], [w, h], [w * 0.94, h * 0.62]]), shade: -0.16 },
      { d: poly([[w * 0.13, h * 0.76], [w * 0.22, h * 0.76], [w * 0.22, h]]), shade: -0.42 },
      { d: poly([[w * 0.87, h * 0.76], [w * 0.78, h * 0.76], [w * 0.78, h]]), shade: -0.42 }] },
  ribbonarc: { name: '휜 리본', ratio: 3, path: (w, h) => `M${pt(w * 0.14, h * 0.14)}Q${pt(w / 2, -h * 0.12)} ${pt(w * 0.86, h * 0.14)}L${pt(w * 0.86, h * 0.76)}Q${pt(w / 2, h * 0.5)} ${pt(w * 0.14, h * 0.76)}Z`,
    under: (w, h) => [
      { d: poly([[0, h * 0.38], [w * 0.24, h * 0.3], [w * 0.24, h * 0.92], [0, h], [w * 0.06, h * 0.68]]), shade: -0.18 },
      { d: poly([[w, h * 0.38], [w * 0.76, h * 0.3], [w * 0.76, h * 0.92], [w, h], [w * 0.94, h * 0.68]]), shade: -0.18 },
      { d: poly([[w * 0.14, h * 0.76], [w * 0.24, h * 0.69], [w * 0.24, h * 0.92]]), shade: -0.45 },
      { d: poly([[w * 0.86, h * 0.76], [w * 0.76, h * 0.69], [w * 0.76, h * 0.92]]), shade: -0.45 }] },
  flag: { name: '깃발 리본', p: { k: 0.14 }, params: ['k'], ratio: 3, path: (w, h, p) => poly([[0, 0], [w, 0], [w * (1 - p.k), h / 2], [w, h], [0, h]]) },
  banner2: { name: '양끝 홈 리본', p: { k: 0.1 }, params: ['k'], ratio: 3.4, path: (w, h, p) => poly([[0, 0], [w, 0], [w * (1 - p.k), h / 2], [w, h], [0, h], [w * p.k, h / 2]]) },
  bookmark: { name: '책갈피', p: { k: 0.2 }, params: ['k'], ratio: 0.62, path: (w, h, p) => poly([[0, 0], [w, 0], [w, h], [w / 2, h * (1 - p.k)], [0, h]]) },
  ticket: { name: '티켓', ratio: 2.1, path: (w, h) => {
    const r = h * 0.14; const c = h * 0.08;
    return `M${pt(c, 0)}L${pt(w - c, 0)}Q${pt(w, 0)} ${pt(w, c)}L${pt(w, h / 2 - r)}A${pt(r, r)} 0 0 0 ${pt(w, h / 2 + r)}L${pt(w, h - c)}Q${pt(w, h)} ${pt(w - c, h)}L${pt(c, h)}Q${pt(0, h)} ${pt(0, h - c)}L${pt(0, h / 2 + r)}A${pt(r, r)} 0 0 0 ${pt(0, h / 2 - r)}L${pt(0, c)}Q0 0 ${pt(c, 0)}Z`;
  } },
  coupon: { name: '쿠폰', ratio: 2.1, path: (w, h) => {
    const n = 8; const s = h / n; const r = pt(s * 0.36, s * 0.36);
    let d = `M0 0L${pt(w, 0)}`;
    for (let i = 0; i < n; i++) d += `L${pt(w, s * (i + 0.14))}A${r} 0 0 0 ${pt(w, s * (i + 0.86))}`;
    d += `L${pt(w, h)}L${pt(0, h)}`;
    for (let i = n - 1; i >= 0; i--) d += `L${pt(0, s * (i + 0.86))}A${r} 0 0 0 ${pt(0, s * (i + 0.14))}`;
    return `${d}Z`;
  } },
  tag: { name: '가격표', ratio: 1.7, rule: 'evenodd', path: (w, h) => poly([[w * 0.24, 0], [w, 0], [w, h], [w * 0.24, h], [0, h / 2]], Math.min(w, h) * 0.08) + ellipseHole(w * 0.17, h * 0.5 - w * 0.04, w * 0.08, w * 0.08) },
  seal: { name: '인장', p: { n: 16 }, params: ['n'], path: (w, h, p) => unitOnce(`seal${Math.round(p.n)}`, () => scallopPath(Math.round(p.n)))(w, h) },
  burst: { name: '폭죽 배지', p: { n: 18, k: 0.82 }, params: ['n', 'k'], path: (w, h, p) => starPath(w, h, Math.round(p.n), p.k) },
  medal: { name: '메달', ratio: 0.72, path: (w, h) => unitOnce('seal14', () => scallopPath(14))(w, h * 0.72),
    under: (w, h) => [
      { d: poly([[w * 0.22, h * 0.55], [w * 0.52, h * 0.62], [w * 0.38, h], [w * 0.27, h * 0.88], [w * 0.1, h * 0.9]]), shade: -0.3 },
      { d: poly([[w * 0.78, h * 0.55], [w * 0.48, h * 0.62], [w * 0.62, h], [w * 0.73, h * 0.88], [w * 0.9, h * 0.9]]), shade: -0.18 }],
    extra: (w, h) => [{ d: ellipsePath(w * 0.17, h * 0.122, w * 0.66, h * 0.476), shade: 0.35 }] },
  corner: { name: '모서리 띠', path: (w, h) => poly([[0, 0], [w * 0.42, 0], [w, h * 0.58], [w, h]]) },
  stampring: { name: '도장 테두리', rule: 'evenodd', path: (w, h) => ellipsePath(0, 0, w, h) + ellipseHole(w * 0.045, h * 0.045, w * 0.91, h * 0.91) + ellipsePath(w * 0.085, h * 0.085, w * 0.83, h * 0.83) + ellipseHole(w * 0.105, h * 0.105, w * 0.79, h * 0.79) },
  crown: { name: '왕관', ratio: 1.3, path: (w, h) => unitOnce('crown', () => 'M8 92L0 24L28 50L50 6L72 50L100 24L92 92Z')(w, h),
    extra: (w, h) => [{ d: roundRect(w * 0.08, h * 0.86, w * 0.84, h * 0.14, 0), shade: -0.18 }, { d: ellipsePath(w * 0.455, h * 0.52, w * 0.09, h * 0.13), shade: 0.6 }] },
  pennant: { name: '삼각 깃발', ratio: 1.5, path: (w, h) => poly([[w * 0.06, 0], [w, h * 0.32], [w * 0.06, h * 0.64]]) + roundRect(0, 0, w * 0.06, h, w * 0.02) },
  laurel: { name: '월계관', ratio: 1.1, path: (w, h) => {
    let d = '';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 2 + side * (0.28 + i * 0.3); const [x, y] = arcPoint(w, h, a, 0.8);
        const t = a + side * (Math.PI / 2) - side * 0.62; const L = Math.min(w, h) * 0.23; const W = L * 0.42;
        const ex = clamp(x + Math.cos(t) * L, 0, w); const ey = clamp(y + Math.sin(t) * L, 0, h); const nx = -Math.sin(t) * W; const ny = Math.cos(t) * W;
        d += `M${pt(x, y)}Q${pt((x + ex) / 2 + nx, (y + ey) / 2 + ny)} ${pt(ex, ey)}Q${pt((x + ex) / 2 - nx, (y + ey) / 2 - ny)} ${pt(x, y)}Z`;
      }
    }
    return d;
  } },
  brush: { name: '붓 자국', p: { seed: 1 }, params: ['seed'], ratio: 3.4, path: (w, h, p) => brushStrip(w, h, p.seed) },
  torn: { name: '찢은 종이', p: { seed: 1 }, params: ['seed'], ratio: 2.2, path: (w, h, p) => {
    const r = rng(p.seed * 31 + 5); const n = Math.max(8, Math.round((w / h) * 14)); const a = h * 0.05; const pts = [];
    for (let i = 0; i <= n; i++) pts.push([(w * i) / n, a * r()]);
    for (let i = n; i >= 0; i--) pts.push([(w * i) / n, h - a * r()]);
    return poly(pts);
  } },
  arch: { name: '아치', ratio: 0.72, path: (w, h) => { const r = Math.min(w / 2, h); return `M0 ${f(h)}L0 ${f(r)}A${pt(w / 2, r)} 0 0 1 ${pt(w, r)}L${pt(w, h)}Z`; } },
  polaroid: { name: '폴라로이드', ratio: 0.84, path: (w, h) => roundRect(0, 0, w, h, 0) },
  film: { name: '필름', ratio: 1.4, rule: 'evenodd', path: (w, h) => {
    let d = roundRect(0, 0, w, h, h * 0.03); const n = Math.max(4, Math.round(w / (h * 0.13))); const s = w / n;
    for (let i = 0; i < n; i++) for (const y of [0.04, 0.88]) d += roundRect(s * (i + 0.25), h * y, s * 0.5, h * 0.08, h * 0.015);
    return d;
  } },
};

function petals(w, h, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2; const s = (Math.PI / n) * 0.95;
    const [x0, y0] = arcPoint(w, h, a, 0.16);
    const [x1, y1] = arcPoint(w, h, a - s, 1.02); const [x2, y2] = arcPoint(w, h, a + s, 1.02);
    const [tx, ty] = arcPoint(w, h, a, 1);
    d += `M${pt(x0, y0)}C${pt((x0 + x1) / 2, (y0 + y1) / 2)} ${pt(x1, y1)} ${pt(tx, ty)}C${pt(x2, y2)} ${pt((x0 + x2) / 2, (y0 + y2) / 2)} ${pt(x0, y0)}Z`;
  }
  return d;
}
/** 붓털이 갈라진 붓 자국 띠: 길이가 다른 가는 획을 위에서 아래로 겹친다 */
export function brushStrip(w, h, seed = 1) {
  const r = rng(seed * 101 + 7); const n = 13; let d = '';
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; const bow = Math.abs(t - 0.5) * 2; // 가운데 획이 가장 길다
    const hh = (h / n) * (1.5 + r() * 0.5); const y = clamp(h * t - hh / 2, 0, h - hh);
    const x0 = h * (0.03 + bow ** 2 * 0.3 + r() * 0.24); const x1 = w - h * (0.03 + bow ** 2 * 0.34 + r() * 0.42);
    const j = () => (r() - 0.5) * hh * 0.35;
    d += `M${pt(x0, y + hh * 0.5)}Q${pt(x0 + hh * 0.2, y + j() * 0.5)} ${pt(x0 + hh * 1.4, y + hh * 0.06)}L${pt(w * 0.5, Math.max(0, y + j() * 0.4))}L${pt(x1 - hh * 2.4, y + hh * 0.05)}Q${pt(x1 - hh, y + hh * 0.1)} ${pt(x1, y + hh * (0.3 + r() * 0.3))}Q${pt(x1 - hh, y + hh * 0.9)} ${pt(x1 - hh * 2.6, y + hh * 0.95)}L${pt(w * 0.5, Math.min(h, y + hh + j() * 0.4))}L${pt(x0 + hh * 1.3, y + hh * 0.96)}Q${pt(x0 + hh * 0.2, y + hh)} ${pt(x0, y + hh * 0.5)}Z`;
  }
  return d;
}

export const PARAM_INFO = {
  r: { label: '모서리 둥글기', min: 0, max: 1, step: 0.01, pct: true },
  n: { label: '개수', min: 3, max: 40, step: 1 },
  k: { label: '깊이·두께', min: 0.02, max: 0.95, step: 0.01, pct: true },
  a: { label: '각도', min: 5, max: 360, step: 1, unit: '°' },
  ax: { label: '꼭짓점 위치', min: 0, max: 1, step: 0.01, pct: true },
  head: { label: '화살촉 길이', min: 0.1, max: 1, step: 0.01, pct: true },
  shaft: { label: '몸통 두께', min: 0.05, max: 1, step: 0.01, pct: true },
  tail: { label: '꼬리 위치', min: 0, max: 1, step: 0.01, pct: true },
  th: { label: '꼬리 길이', min: 0.02, max: 0.5, step: 0.01, pct: true },
  seed: { label: '모양 바꾸기', min: 1, max: 99, step: 1 },
};

/** 그릴 조각 목록: [{ d, rule, shade?, color?, stroke? }] — 첫 번째 role:'main' 이 몸통 */
export function shapeParts(kind, w, h, p = {}) {
  const def = SHAPES[kind] || SHAPES.rect;
  const params = { ...def.p, ...p };
  const parts = [];
  if (def.under) parts.push(...def.under(w, h, params));
  parts.push({ d: def.path(w, h, params), rule: def.rule || 'nonzero', main: true });
  if (def.extra) parts.push(...def.extra(w, h, params));
  return parts;
}
export function shapePath(kind, w, h, p) {
  const def = SHAPES[kind] || SHAPES.rect;
  return def.path(w, h, { ...def.p, ...p });
}
export const shapeRatio = (kind) => SHAPES[kind]?.ratio || 1;
