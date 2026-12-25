// 사진 픽셀 계산. ImageData 와 숫자만 다루는 순수 함수라 화면 없이도 시험할 수 있다.
import { clamp } from './util.js';

const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const far = (d, i, r, g, b) => { const x = d[i] - r; const y = d[i + 1] - g; const z = d[i + 2] - b; return Math.sqrt(x * x * 0.3 + y * y * 0.5 + z * z * 0.2) * 1.0; };

/**
 * (x,y) 와 비슷한 색으로 이어진 곳을 투명하게 만든다. tol 0~100. joined=false 면 떨어진 곳까지 모두.
 * 지운 픽셀 수를 돌려준다
 */
export function wandErase(img, x, y, tol, joined = true) {
  const { width: w, height: h, data: d } = img; x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= w || y >= h) return 0;
  const k = (y * w + x) * 4; const [r, g, b] = [d[k], d[k + 1], d[k + 2]]; const lim = 2 + tol * 1.6; const edge = lim * 0.45 + 6; const n = w * h; const mark = new Uint8Array(n); let gone = 0;
  if (joined) {
    const stack = new Int32Array(n); let top = 0; stack[top++] = y * w + x; mark[y * w + x] = 1;
    const go = (q) => { if (mark[q]) return; const e = far(d, q * 4, r, g, b); if (e <= lim && d[q * 4 + 3]) { mark[q] = 1; stack[top++] = q; } else mark[q] = 2; };
    while (top) { const p = stack[--top]; const px = p % w; if (px > 0) go(p - 1); if (px < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < n - w) go(p + w); }
  } else for (let p = 0; p < n; p++) { const e = far(d, p * 4, r, g, b); mark[p] = e <= lim ? 1 : e <= lim + edge ? 2 : 0; }
  for (let p = 0; p < n; p++) {
    if (mark[p] === 1) { d[p * 4 + 3] = 0; gone++; } else if (mark[p] === 2) { const t = smooth((far(d, p * 4, r, g, b) - lim) / edge); d[p * 4 + 3] = Math.round(d[p * 4 + 3] * t); }
  }
  return gone;
}

/** 가장자리 색을 배경으로 보고 안쪽으로 번져 가며 지운다 (단색·은은한 배경용) */
export function borderErase(img, tol) {
  const { width: w, height: h, data: d } = img; const n = w * h; const mark = new Uint8Array(n); const stack = new Int32Array(n); let top = 0; const lim = 6 + tol * 1.5; const step = 5 + tol * 0.28;
  // 테두리에서 대표 색을 최대 4개 모은다
  const refs = []; const rim = []; for (let x = 0; x < w; x += Math.max(1, w >> 6)) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += Math.max(1, h >> 6)) rim.push(y * w, y * w + w - 1);
  for (const p of rim) { const i = p * 4; let hit = refs.find((c) => far(d, i, c[0], c[1], c[2]) < 24); if (!hit) { hit = [d[i], d[i + 1], d[i + 2], 0]; refs.push(hit); } hit[3]++; }
  refs.sort((a, b) => b[3] - a[3]); const bg = refs.filter((c) => c[3] > rim.length * 0.06).slice(0, 4); if (!bg.length) bg.push(refs[0]);
  const near = (i) => { let m = Infinity; for (const c of bg) { const e = far(d, i, c[0], c[1], c[2]); if (e < m) m = e; } return m; };
  const seed = (p) => { if (!mark[p] && near(p * 4) <= lim) { mark[p] = 1; stack[top++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); } for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (top) {
    const p = stack[--top]; const px = p % w; const i = p * 4; const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    const go = (q) => { if (mark[q] === 1) return; const j = q * 4; const e = near(j); if (e <= lim || (e <= lim * 1.9 && far(d, j, r, g, b) <= step)) { mark[q] = 1; stack[top++] = q; } else mark[q] = 2; };
    if (px > 0) go(p - 1); if (px < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < n - w) go(p + w);
  }
  const mask = new Float32Array(n); let kept = 0; for (let p = 0; p < n; p++) { mask[p] = mark[p] === 1 ? 0 : 1; kept += mask[p]; }
  if (kept < n * 0.002) return 0;
  applyMask(img, featherMask(mask, w, h, 1)); return n - kept;
}
/** 마스크 경계를 부드럽게 (반지름 r 상자 흐림 두 번) */
export function featherMask(mask, w, h, r) {
  if (r < 1) return mask;
  let a = mask; const pass = (src, horizontal) => {
    const out = new Float32Array(src.length); const [len, lines, s, t] = horizontal ? [w, h, 1, w] : [h, w, w, 1];
    for (let l = 0; l < lines; l++) { let sum = 0; const o = l * t; for (let i = -r; i <= r; i++) sum += src[o + clamp(i, 0, len - 1) * s]; for (let i = 0; i < len; i++) { out[o + i * s] = sum / (2 * r + 1); sum += src[o + Math.min(len - 1, i + r + 1) * s] - src[o + Math.max(0, i - r) * s]; } }
    return out;
  };
  for (let k = 0; k < 2; k++) a = pass(pass(a, true), false);
  return a;
}
export function applyMask(img, mask) { const d = img.data; for (let p = 0; p < mask.length; p++) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * clamp(mask[p], 0, 1)); }
/** 투명하지 않은 부분의 바깥 상자 */
export function opaqueBox(img, min = 8) {
  const { width: w, height: h, data: d } = img; let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 밝게(+)·어둡게(-) */
export function tone(img, amount) {
  const d = img.data; const lut = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const t = i / 255; lut[i] = 255 * (amount > 0 ? t + (1 - t) * amount * (0.35 + t * 0.65) : t * (1 + amount * (1.15 - t * 0.45))); }
  for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; } return img;
}
/** 선명하게 (3×3 이웃 평균과의 차이를 더한다) */
export function sharpen(img, amount) {
  const { width: w, height: h, data: d } = img; const s = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const l = x ? i - 4 : i; const r = x < w - 1 ? i + 4 : i; const u = y ? i - w * 4 : i; const b = y < h - 1 ? i + w * 4 : i; for (let c = 0; c < 3; c++) d[i + c] = s[i + c] + (s[i + c] * 4 - s[l + c] - s[r + c] - s[u + c] - s[b + c]) * amount; }
  return img;
}

/** 손가락으로 미는 듯한 변형. src 는 원래 픽셀, (cx,cy) 중심에서 (dx,dy) 만큼 민다 */
export function pushWarp(img, cx, cy, r, dx, dy) {
  const { width: w, height: h, data: d } = img; const s = new Uint8ClampedArray(d); const x0 = Math.max(0, Math.floor(cx - r)); const x1 = Math.min(w - 1, Math.ceil(cx + r)); const y0 = Math.max(0, Math.floor(cy - r)); const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const q = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r); if (q >= 1) continue;
    const f = (1 - q) * (1 - q); bilinear(s, w, h, x - dx * f, y - dy * f, d, (y * w + x) * 4);
  }
  return img;
}
/** 볼록(+)·오목(-) */
export function pinchWarp(img, cx, cy, r, amount) {
  const { width: w, height: h, data: d } = img; const s = new Uint8ClampedArray(d);
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) { const q = Math.hypot(x - cx, y - cy) / r; if (q >= 1) continue; const f = 1 - amount * (1 - q) * (1 - q); bilinear(s, w, h, cx + (x - cx) * f, cy + (y - cy) * f, d, (y * w + x) * 4); }
  return img;
}
function bilinear(s, w, h, x, y, out, o) {
  x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const xi = x | 0; const yi = y | 0; const fx = x - xi; const fy = y - yi; const i = (yi * w + xi) * 4; const a = (1 - fx) * (1 - fy); const b = fx * (1 - fy); const c = (1 - fx) * fy; const e = fx * fy; const j = i + w * 4;
  for (let k = 0; k < 4; k++) out[o + k] = s[i + k] * a + s[i + 4 + k] * b + s[j + k] * c + s[j + 4 + k] * e;
}

/** 점(cx,cy) 둘레 r 만큼을 가장 비슷한 이웃 자리의 살로 덮는다. 흉터·점·작은 물건 지우기 */
export function healSpot(img, cx, cy, r) {
  const { width: w, height: h, data: d } = img; cx = Math.round(cx); cy = Math.round(cy); r = Math.max(2, Math.round(r)); const ring = []; const R = Math.ceil(r * 1.25);
  for (let a = 0; a < 40; a++) for (const q of [1.05, 1.22]) { const x = Math.round(Math.cos((a / 40) * 6.2832) * r * q); const y = Math.round(Math.sin((a / 40) * 6.2832) * r * q); if (cx + x >= 0 && cy + y >= 0 && cx + x < w && cy + y < h) ring.push([x, y]); }
  if (!ring.length) return false;
  let best = null;
  for (const m of [2.3, 3, 4, 5.2]) for (let a = 0; a < 20; a++) {
    const ox = Math.round(Math.cos((a / 20) * 6.2832) * r * m); const oy = Math.round(Math.sin((a / 20) * 6.2832) * r * m);
    if (cx + ox - R < 0 || cy + oy - R < 0 || cx + ox + R >= w || cy + oy + R >= h) continue;
    // 둘레가 얼마나 닮았는지 + 그 자리 안쪽이 얼마나 고른지
    let e = m * 14; const mean = [0, 0, 0]; for (const [x, y] of ring) { const i = ((cy + y) * w + cx + x) * 4; const j = ((cy + oy + y) * w + cx + ox + x) * 4; for (let c = 0; c < 3; c++) { const v = d[i + c] - d[j + c]; e += (v * v) / ring.length; mean[c] += v / ring.length; } }
    let rough = 0; for (let k = 0; k < 24; k++) { const t = (k / 24) * 6.2832; const q = r * 0.55; const j = ((cy + oy + Math.round(Math.sin(t) * q)) * w + cx + ox + Math.round(Math.cos(t) * q)) * 4; const o = ring[(k * 3) % ring.length]; const i = ((cy + oy + o[1]) * w + cx + ox + o[0]) * 4; for (let c = 0; c < 3; c++) rough += (d[j + c] - d[i + c]) ** 2 / 24; }
    e += rough * 0.7; if (!best || e < best.e) best = { e, ox, oy, mean };
  }
  if (!best) return false;
  const s = new Uint8ClampedArray((2 * R + 1) * (2 * R + 1) * 3); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const j = (clamp(cy + best.oy + y, 0, h - 1) * w + clamp(cx + best.ox + x, 0, w - 1)) * 4; const o = ((y + R) * (2 * R + 1) + x + R) * 3; for (let c = 0; c < 3; c++) s[o + c] = clamp(d[j + c] + best.mean[c], 0, 255); }
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { if (cx + x < 0 || cy + y < 0 || cx + x >= w || cy + y >= h) continue; const t = smooth((1.2 - Math.hypot(x, y) / r) / 0.4); if (t <= 0) continue; const i = ((cy + y) * w + cx + x) * 4; const o = ((y + R) * (2 * R + 1) + x + R) * 3; for (let c = 0; c < 3; c++) d[i + c] += (s[o + c] - d[i + c]) * t; }
  return true;
}

/** 네 점 p(왼위·오위·오아래·왼아래)로 옮기는 원근 행렬 [a..h] : 단위 사각형 → p */
export function quadMatrix(p) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p; const dx1 = x1 - x2; const dx2 = x3 - x2; const dx3 = x0 - x1 + x2 - x3; const dy1 = y1 - y2; const dy2 = y3 - y2; const dy3 = y0 - y1 + y2 - y3; const den = dx1 * dy2 - dx2 * dy1 || 1e-9; const g = (dx3 * dy2 - dx2 * dy3) / den; const h = (dx1 * dy3 - dx3 * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h];
}
export function invertQuad([a, b, c, d, e, f, g, h]) {
  const A = e - f * h; const B = c * h - b; const C = b * f - c * e; const D = f * g - d; const E = a - c * g; const F = c * d - a * f; const G = d * h - e * g; const H = b * g - a * h; const I = a * e - b * d; return [A, B, C, D, E, F, G, H, I];
}
/** src 를 네 점 p(출력 픽셀 좌표)에 맞춰 비튼 새 그림 w×h */
export function warpQuad(src, p, w, h) {
  const out = new ImageData(w, h); const m = invertQuad(quadMatrix(p)); const { width: sw, height: sh, data: s } = src; const d = out.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + 0.5; const Y = y + 0.5; const q = m[6] * X + m[7] * Y + m[8]; const u = (m[0] * X + m[1] * Y + m[2]) / q; const v = (m[3] * X + m[4] * Y + m[5]) / q; const ex = u * sw; const ey = v * sh;
    if (ex < -0.5 || ey < -0.5 || ex > sw + 0.5 || ey > sh + 0.5) continue;
    const o = (y * w + x) * 4; bilinear(s, sw, sh, ex - 0.5, ey - 0.5, d, o); const cover = clamp(ex + 0.5, 0, 1) * clamp(ey + 0.5, 0, 1) * clamp(sw + 0.5 - ex, 0, 1) * clamp(sh + 0.5 - ey, 0, 1); d[o + 3] *= cover;
  }
  return out;
}
