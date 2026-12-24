import { clamp, round } from './util.js';

const NAMED = { transparent: '#00000000', white: '#ffffff', black: '#000000' };

/** '#rgb' '#rrggbb' '#rrggbbaa' 'rgba()' → { r, g, b, a } (a 는 0~1) */
export function parseColor(input) {
  if (!input || typeof input !== 'string') return { r: 0, g: 0, b: 0, a: 1 };
  let s = NAMED[input] || input.trim();
  const fn = s.match(/^rgba?\(([^)]+)\)$/i);
  if (fn) {
    const p = fn[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0, a: p[3] ?? 1 };
  }
  s = s.replace('#', '');
  if (s.length === 3 || s.length === 4) s = [...s].map((c) => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0, a: 1 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: s.length === 8 ? parseInt(s.slice(6), 16) / 255 : 1 };
}

const hex2 = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
export const toHex = ({ r, g, b, a = 1 }) => `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 0.999 ? hex2(a * 255) : ''}`;
export const withAlpha = (color, a) => toHex({ ...parseColor(color), a });

export function mix(c1, c2, t) {
  const a = parseColor(c1);
  const b = parseColor(c2);
  return toHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a + (b.a - a.a) * t });
}
export const lighten = (c, t) => mix(c, withAlpha('#ffffff', parseColor(c).a), t);
export const darken = (c, t) => mix(c, withAlpha('#000000', parseColor(c).a), t);

export function rgbToHsv({ r, g, b, a = 1 }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max, a };
}

export function hsvToRgb({ h, s, v, a = 1 }) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return { r: f(5), g: f(3), b: f(1), a };
}
export const hsv = (h, s, v) => toHex(hsvToRgb({ h: ((h % 360) + 360) % 360, s, v }));

export function luminance(color) {
  const { r, g, b } = parseColor(color);
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export const readableOn = (bg) => (luminance(bg) > 0.4 ? '#17171a' : '#ffffff');

/** 사용자가 직접 친 값('f00', '#FF0000', 'rgb(…)')을 정리한다. 못 읽으면 null */
export function normalizeHex(text) {
  const s = text.trim();
  if (/^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return toHex(parseColor(s.startsWith('#') ? s : `#${s}`));
  if (/^rgba?\(/i.test(s)) return toHex(parseColor(s));
  return null;
}

export const describeAlpha = (color) => `${round(parseColor(color).a * 100)}%`;

/** 사진 픽셀에서 대표 색 n 개를 뽑는다 (중앙값 분할) */
export function extractPalette(imageData, n = 6) {
  const px = [];
  const d = imageData.data;
  const step = Math.max(4, Math.floor(d.length / 4 / 12000) * 4);
  for (let i = 0; i < d.length; i += step) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) return [];
  let boxes = [px];
  while (boxes.length < n) {
    let bi = -1;
    let best = 0;
    let ch = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        const score = (hi - lo) * Math.sqrt(box.length);
        if (score > best) { best = score; bi = i; ch = c; }
      }
    });
    if (bi < 0) break;
    const box = boxes[bi].sort((a, b) => a[ch] - b[ch]);
    const mid = box.length >> 1;
    boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
  }
  boxes = boxes.sort((a, b) => b.length - a.length);
  return boxes.map((box) => {
    const s = [0, 0, 0];
    for (const p of box) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
    return toHex({ r: s[0] / box.length, g: s[1] / box.length, b: s[2] / box.length });
  });
}
