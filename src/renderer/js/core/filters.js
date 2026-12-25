// 사진 보정과 필터. 픽셀을 직접 계산하므로 화면·PNG·PDF 결과가 모두 같다.
import { clamp, makeCanvas } from './util.js';
import { parseColor } from './color.js';

/** 보정 항목 (모두 -100~100 또는 0~100) */
export const ADJUST = [
  ['br', '밝기', -100], ['ct', '대비', -100], ['ex', '노출', -100], ['hl', '밝은 영역', -100], ['sd', '어두운 영역', -100], ['st', '채도', -100],
  ['vb', '생동감', -100], ['tp', '색온도', -100], ['tn', '색조', -100], ['hu', '색상 회전', -180], ['fd', '물 빠진 느낌', 0], ['sh', '선명도', 0], ['bl', '흐림', 0], ['vg', '가장자리 어둡게', 0], ['gr', '필름 입자', 0],
].map(([key, label, min]) => ({ key, label, min, max: key === 'hu' ? 180 : 100 }));

/** 필터: a=보정값, mono=흑백, duo=[어두운색,밝은색], split=[그림자색,하이라이트색,세기], poster=단계 */
export const FILTERS = [
  { id: 'vivid', name: '생생하게', a: { st: 28, vb: 22, ct: 14, sh: 18 } },
  { id: 'clear', name: '맑음', a: { ex: 10, br: 6, sd: 22, vb: 18, tp: -6 } },
  { id: 'food', name: '맛있게', a: { tp: 16, st: 20, br: 6, ct: 8, sh: 14 } },
  { id: 'skin', name: '뽀얀 피부', a: { ex: 12, ct: -12, hl: 10, tp: 4, st: -6 } },
  { id: 'warm', name: '따뜻한 오후', a: { tp: 30, st: 6, ct: 4, fd: 8 }, split: ['#4a2c17', '#ffd9a0', 0.16] },
  { id: 'cool', name: '차가운 새벽', a: { tp: -30, st: -8, ct: 6 }, split: ['#10294a', '#cfe8ff', 0.16] },
  { id: 'film', name: '필름', a: { ct: -6, st: -12, fd: 24, tp: 6, gr: 16 }, split: ['#173a3f', '#ffd7a8', 0.2] },
  { id: 'vintage', name: '빈티지', a: { st: -30, fd: 30, tp: 20, vg: 32, gr: 14 }, split: ['#3b2a4d', '#f6d8a8', 0.24] },
  { id: 'fade', name: '빛바랜', a: { ct: -24, st: -22, fd: 38, br: 6 } },
  { id: 'cinema', name: '시네마', a: { ct: 18, st: -6, vg: 26 }, split: ['#04364a', '#ff9d5c', 0.32] },
  { id: 'drama', name: '드라마틱', a: { ct: 38, sd: -20, hl: 12, st: -14, sh: 30, vg: 24 } },
  { id: 'pastel', name: '파스텔', a: { ct: -22, br: 14, st: -14, fd: 18 }, split: ['#a08bd6', '#ffe3ef', 0.22] },
  { id: 'sakura', name: '벚꽃', a: { br: 10, tn: 22, st: -4, fd: 12 }, split: ['#7a4d72', '#ffd6e6', 0.22] },
  { id: 'forest', name: '숲속', a: { tn: -20, tp: -4, st: 6, ct: 8, fd: 8 }, split: ['#0f3326', '#e9f2c7', 0.2] },
  { id: 'sunset', name: '노을', a: { tp: 36, tn: 12, st: 18, ct: 8 }, split: ['#4c1d59', '#ffb26b', 0.3] },
  { id: 'night', name: '밤거리', a: { br: -10, ct: 22, st: 8, tp: -18, vg: 34 }, split: ['#0a0f3d', '#ffd08a', 0.24] },
  { id: 'mono', name: '흑백', mono: true, a: { ct: 10 } },
  { id: 'noir', name: '누아르', mono: true, a: { ct: 48, vg: 38, gr: 18, sd: -14 } },
  { id: 'silver', name: '은은한 흑백', mono: true, a: { ct: -14, br: 8, fd: 20 } },
  { id: 'sepia', name: '세피아', mono: true, a: { ct: 4, fd: 10 }, duo: ['#2e1c0e', '#f7e6c8'] },
  { id: 'cyan', name: '청사진', duo: ['#06234d', '#dff1ff'], a: { ct: 12 } },
  { id: 'duopink', name: '듀오 핑크', duo: ['#3a0ca3', '#ff9ec7'], a: { ct: 16 } },
  { id: 'duoorange', name: '듀오 오렌지', duo: ['#13294b', '#ff8c42'], a: { ct: 18 } },
  { id: 'duogreen', name: '듀오 그린', duo: ['#14213d', '#b7f171'], a: { ct: 18 } },
  { id: 'pop', name: '팝아트', poster: 5, a: { st: 60, ct: 24 } },
  { id: 'invert', name: '반전', invert: true, a: {} },
];
export const filterById = (id) => FILTERS.find((f) => f.id === id);

export const hasAdjust = (n) => !!n.filter || Object.values(n.adj || {}).some(Boolean);

/** 필터와 사용자 보정을 합친다 */
function settings(n) {
  const f = filterById(n.filter);
  const k = (n.fstr ?? 100) / 100;
  const a = {};
  for (const { key } of ADJUST) a[key] = (n.adj?.[key] || 0) + (f?.a?.[key] || 0) * k;
  return { a, f, k };
}

/** src(캔버스)를 보정한 새 캔버스. scale 은 원본 대비 배율(흐림·입자 크기를 맞추는 데 쓴다) */
export function applyFilters(src, n, scale = 1) {
  const { a, f, k } = settings(n);
  const { width: w, height: h } = src;
  let work = src;
  if (a.bl > 0) {
    const r = (a.bl / 100) * 0.035 * Math.max(w, h);
    work = makeCanvas(w, h); const g = work.getContext('2d');
    // 가장자리가 투명해지지 않게 조금 크게 깔고 흐린다
    g.filter = `blur(${r}px)`; g.drawImage(src, -r, -r, w + r * 2, h + r * 2); g.drawImage(src, 0, 0);
  }
  const out = makeCanvas(w, h); const g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(work, 0, 0);
  const img = g.getImageData(0, 0, w, h); const d = img.data;

  let soft = null;
  if (a.sh > 0) {
    const c = makeCanvas(w, h); const q = c.getContext('2d', { willReadFrequently: true });
    q.filter = `blur(${Math.max(0.8, 1.4 * scale)}px)`; q.drawImage(work, 0, 0);
    soft = q.getImageData(0, 0, w, h).data;
  }
  const sharp = (a.sh / 100) * 1.6;

  // 채널별 곡선은 표로 미리 계산한다
  const lut = [new Float32Array(256), new Float32Array(256), new Float32Array(256)];
  const contrast = a.ct >= 0 ? 1 + (a.ct / 100) * 1.4 : 1 + a.ct / 125;
  const expo = 2 ** (a.ex / 60); const lift = a.br * 0.7; const fade = (a.fd / 100) * 70;
  const warm = a.tp * 0.42; const tint = a.tn * 0.36;
  const shift = [warm + tint * 0.4, -tint * 0.8, -warm + tint * 0.4];
  for (let c = 0; c < 3; c++) for (let i = 0; i < 256; i++) {
    let v = i * expo + lift + shift[c];
    v = (v - 128) * contrast + 128;
    if (fade) v = fade + v * (1 - fade / 290);
    lut[c][i] = v;
  }
  const sat = 1 + a.st / 100; const vib = a.vb / 100; const hi = a.hl / 100; const lo = a.sd / 100;
  const hue = (a.hu * Math.PI) / 180; const ch = Math.cos(hue); const sh = Math.sin(hue);
  const M = hue ? [0.213 + ch * 0.787 - sh * 0.213, 0.715 - ch * 0.715 - sh * 0.715, 0.072 - ch * 0.072 + sh * 0.928, 0.213 - ch * 0.213 + sh * 0.143, 0.715 + ch * 0.285 + sh * 0.14, 0.072 - ch * 0.072 - sh * 0.283, 0.213 - ch * 0.213 - sh * 0.787, 0.715 - ch * 0.715 + sh * 0.715, 0.072 + ch * 0.928 + sh * 0.072] : null;
  const duo = f?.duo?.map(parseColor); const split = f?.split && [parseColor(f.split[0]), parseColor(f.split[1]), f.split[2] * k];
  const vg = a.vg / 100; const gr = (a.gr / 100) * 70; const cx = w / 2; const cy = h / 2; const rr = 1 / (cx * cx + cy * cy);
  const steps = f?.poster ? 255 / (f.poster - 1) : 0;

  for (let y = 0, i = 0; y < h; y++) {
    const dy = (y - cy) * (y - cy);
    for (let x = 0; x < w; x++, i += 4) {
      if (!d[i + 3]) continue;
      let r0 = d[i]; let g0 = d[i + 1]; let b0 = d[i + 2];
      if (soft) { r0 = clamp(r0 + (r0 - soft[i]) * sharp, 0, 255) | 0; g0 = clamp(g0 + (g0 - soft[i + 1]) * sharp, 0, 255) | 0; b0 = clamp(b0 + (b0 - soft[i + 2]) * sharp, 0, 255) | 0; }
      let r = lut[0][r0]; let gg = lut[1][g0]; let b = lut[2][b0];
      let l = 0.299 * r + 0.587 * gg + 0.114 * b;
      if (hi || lo) {
        const t = clamp(l / 255, 0, 1);
        const m = hi * 90 * t * t * (hi > 0 ? 1 - t * 0.5 : 1) + lo * 90 * (1 - t) * (1 - t) * (lo > 0 ? 0.35 + t : 1);
        r += m; gg += m; b += m; l += m;
      }
      if (M) { const nr = r * M[0] + gg * M[1] + b * M[2]; const ng = r * M[3] + gg * M[4] + b * M[5]; b = r * M[6] + gg * M[7] + b * M[8]; r = nr; gg = ng; }
      let s = sat;
      if (vib) { const mx = Math.max(r, gg, b); const mn = Math.min(r, gg, b); s += vib * (1 - clamp((mx - mn) / 255, 0, 1)) * 0.9; }
      if (s !== 1) { r = l + (r - l) * s; gg = l + (gg - l) * s; b = l + (b - l) * s; }
      if (f?.mono) { r += (l - r) * k; gg += (l - gg) * k; b += (l - b) * k; }
      if (f?.invert) { r += (255 - 2 * r) * k; gg += (255 - 2 * gg) * k; b += (255 - 2 * b) * k; }
      if (duo) { const t = clamp(l / 255, 0, 1); r += (duo[0].r + (duo[1].r - duo[0].r) * t - r) * k; gg += (duo[0].g + (duo[1].g - duo[0].g) * t - gg) * k; b += (duo[0].b + (duo[1].b - duo[0].b) * t - b) * k; }
      if (split) { const t = clamp(l / 255, 0, 1); const p = split[0]; const q = split[1]; const wS = (1 - t) * split[2]; const wH = t * split[2]; r += (p.r - r) * wS + (q.r - r) * wH; gg += (p.g - gg) * wS + (q.g - gg) * wH; b += (p.b - b) * wS + (q.b - b) * wH; }
      if (steps) { r += (Math.round(r / steps) * steps - r) * k; gg += (Math.round(gg / steps) * steps - gg) * k; b += (Math.round(b / steps) * steps - b) * k; }
      if (vg) { const q = ((x - cx) * (x - cx) + dy) * rr; const m = 1 - vg * 0.85 * q * q * 1.15 - vg * 0.12 * q; r *= m; gg *= m; b *= m; }
      if (gr) { const u = Math.floor(x / Math.max(1, scale)); const v = Math.floor(y / Math.max(1, scale)); let z = Math.imul(u + 1, 0x9e3779b1) ^ Math.imul(v + 7, 0x85ebca77); z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d); z = Math.imul(z ^ (z >>> 12), 0x297a2d39); z ^= z >>> 15; const e = (z & 1023) / 1023 - 0.5; r += e * gr; gg += e * gr; b += e * gr; }
      d[i] = r; d[i + 1] = gg; d[i + 2] = b;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}
