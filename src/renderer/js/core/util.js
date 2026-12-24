// 여러 모듈에서 함께 쓰는 작은 도우미 모음

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rad = (deg) => (deg * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const round = (v, digits = 0) => {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
};
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

let counter = 0;
export const uid = (prefix = 'n') =>
  `${prefix}${Date.now().toString(36).slice(-6)}${(counter++ % 1296).toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** 같은 씨앗이면 항상 같은 순서를 돌려주는 난수 (화면·내보내기 결과가 같아야 해서 필요) */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function debounce(fn, ms) {
  let t;
  const run = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  run.cancel = () => clearTimeout(t);
  return run;
}

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });
/** 글자 단위(이모지·조합형 포함)로 나눈다 → [{ s: 시작 위치, t: 글자 }] */
export function graphemes(text) {
  const out = [];
  for (const g of segmenter.segment(text)) out.push({ s: g.index, t: g.segment });
  return out;
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들지 못했어요'))), type, quality));
}

export async function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
