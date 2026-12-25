// 사진 파일 보관소.  id → 원본 파일(blob) + 풀어 놓은 그림.
// 편집할 때마다 새 자산이 생기므로(실행취소용) 오래 안 쓴 그림은 메모리에서 내리고 필요할 때 다시 푼다.
import { canvasToBlob, makeCanvas, uid } from './util.js';

const MAX_SIDE = 5000; // 이보다 큰 사진은 가져올 때 줄인다
const MAX_DECODED = 140e6; // 동시에 풀어 둘 수 있는 총 픽셀 수
const store = new Map();
const listeners = new Set();
export const onAssetReady = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const announce = (a) => { for (const fn of listeners) fn(a); };

let tick = 0;
export const getAsset = (id) => store.get(id) || null;
export const hasAsset = (id) => store.has(id);
export const allAssets = () => [...store.values()];

export function putAsset({ id = uid('a'), name = '사진', blob = null, w, h, src = null, vector = false }) {
  const a = { id, name, blob, w, h, src, vector, mips: [], loading: null, used: ++tick };
  store.set(id, a);
  trim(a);
  return a;
}

/** 오래 안 쓴 그림부터 메모리에서 내린다 (파일은 남아 있어서 다시 풀 수 있다) */
function trim(keep) {
  let total = 0;
  const live = [...store.values()].filter((a) => a.src && !a.vector).sort((a, b) => b.used - a.used);
  for (const a of live) {
    total += a.w * a.h * 1.34;
    if (total > MAX_DECODED && a !== keep && a.blob) { a.src.close?.(); a.src = null; a.mips = []; }
  }
}

async function decodeSvg(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = 'async';
  try { img.src = url; await img.decode(); } catch { throw new Error('SVG 파일을 읽지 못했어요'); }
  return img;
}
export function load(a) {
  if (a.src) return Promise.resolve(a);
  a.loading ||= (a.vector ? decodeSvg(a.blob) : createImageBitmap(a.blob)).then((src) => { a.src = src; a.loading = null; a.mips = []; trim(a); announce(a); return a; }, (e) => { a.loading = null; a.broken = true; throw e; });
  return a.loading;
}

/** 지금 바로 그릴 수 있는 그림. scale 은 원본 픽셀 하나가 화면에서 차지하는 크기. 아직이면 null 을 주고 뒤에서 푼다 */
export function bitmapOf(id, scale = 1) {
  const a = store.get(id);
  if (!a) return null;
  a.used = ++tick;
  if (!a.src) { if (!a.broken) load(a).catch(() => {}); return null; }
  if (a.vector || a.live || scale >= 0.5) return { img: a.src, w: a.src.width || a.w, h: a.src.height || a.h };
  const level = Math.min(6, Math.floor(Math.log2(1 / Math.max(1e-3, scale))));
  for (let i = a.mips.length; i < level; i++) {
    const from = i ? a.mips[i - 1] : a.src; const c = makeCanvas(Math.max(1, from.width >> 1), Math.max(1, from.height >> 1)); const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, c.width, c.height); a.mips.push(c);
  }
  const m = a.mips[level - 1];
  return { img: m, w: m.width, h: m.height };
}

export const ready = (ids) => Promise.all([...ids].map((id) => { const a = store.get(id); return a ? load(a).catch(() => null) : null; }));

/** SVG 에 크기가 없으면 viewBox 로 채워 넣고 스크립트는 지운다 */
function cleanSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error('SVG 파일을 읽지 못했어요');
  for (const el of doc.querySelectorAll('script,foreignObject')) el.remove();
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  let w = parseFloat(svg.getAttribute('width')); let h = parseFloat(svg.getAttribute('height'));
  if (!(w > 0) || /%$/.test(svg.getAttribute('width') || '')) w = vb[2] || 300;
  if (!(h > 0) || /%$/.test(svg.getAttribute('height') || '')) h = vb[3] || w;
  if (vb.length !== 4) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const k = Math.max(1, 1200 / Math.max(w, h)); // 확대해도 또렷하게
  svg.setAttribute('width', w * k); svg.setAttribute('height', h * k);
  return { text: new XMLSerializer().serializeToString(svg), w, h };
}

// eslint-disable-next-line no-control-regex -- 파일 머리글은 글자가 아니라 바이트다
const SIGNATURES = [[/^\x89PNG/, 'image/png'], [/^\xff\xd8\xff/, 'image/jpeg'], [/^GIF8/, 'image/gif'], [/^RIFF....WEBP/s, 'image/webp'], [/^BM/, 'image/bmp'], [/^....ftyp(avif|avis)/s, 'image/avif'], [/^....ftyp(heic|heix|hevc|mif1|msf1)/s, 'image/heic'], [/^\x00\x00\x01\x00/, 'image/x-icon']];
async function sniff(blob) {
  const head = String.fromCharCode(...new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
  return SIGNATURES.find(([re]) => re.test(head))?.[1] || null;
}

/** 파일 하나를 자산으로 가져온다. 못 읽는 형식이면 사람이 읽을 수 있는 이유와 함께 실패한다 */
export async function importBlob(blob, name = '사진', id) {
  if (!blob.size) throw new Error('빈 파일이에요');
  const kind = await sniff(blob);
  if (kind === 'image/heic') throw new Error('HEIC 사진은 열 수 없어요. JPG나 PNG로 바꿔서 올려 주세요');
  if (!kind) {
    const text = await blob.slice(0, 2048).text();
    if (!/<svg[\s>]/i.test(text)) throw new Error('지원하지 않는 형식이에요. JPG, PNG, WebP, GIF, BMP, AVIF, SVG 파일을 올려 주세요');
    const s = cleanSvg(await blob.text());
    const clean = new Blob([s.text], { type: 'image/svg+xml' });
    const img = await decodeSvg(clean);
    return putAsset({ id, name, blob: clean, w: s.w, h: s.h, src: img, vector: true });
  }
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch { throw new Error('사진 파일이 손상됐거나 열 수 없는 형식이에요'); }
  const k = MAX_SIDE / Math.max(bmp.width, bmp.height);
  if (k < 1) {
    const c = makeCanvas(bmp.width * k, bmp.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    return assetFromCanvas(c, name, { id });
  }
  return putAsset({ id, name, blob: blob.type === kind ? blob : new Blob([blob], { type: kind }), w: bmp.width, h: bmp.height, src: bmp });
}

/** 편집한 캔버스를 새 자산으로 만든다. 파일로 바꾸는 일은 뒤에서 한다 */
export function assetFromCanvas(canvas, name = '사진', { id, alpha } = {}) {
  const a = putAsset({ id, name, w: canvas.width, h: canvas.height, src: canvas }); a.alpha = alpha !== false;
  a.encoding = (alpha === false ? canvasToBlob(canvas, 'image/jpeg', 0.97) : canvasToBlob(canvas, 'image/webp', 0.98)).then((b) => { a.blob = b; a.encoding = null; trim(a); return b; });
  a.encoding.catch(() => {});
  return a;
}
export async function blobOf(id) {
  const a = store.get(id);
  if (!a) return null;
  if (a.encoding) await a.encoding;
  return a.blob;
}
/** 투명한 곳이 있을 수 있는 사진인지 (JPEG 는 없다) */
export const mayHaveAlpha = (a) => a.alpha ?? (a.vector || a.blob?.type !== 'image/jpeg');

/** 원본 크기의 캔버스 복사본 (픽셀 편집용) */
export async function canvasOf(id, maxSide = Infinity) {
  const a = store.get(id);
  if (!a) return null;
  await load(a);
  const s = a.vector ? 1600 / Math.max(a.w, a.h) : 1; const k = Math.min(1, maxSide / (Math.max(a.w, a.h) * s)) * s;
  const c = makeCanvas(a.w * k, a.h * k); const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(a.src, 0, 0, c.width, c.height);
  return c;
}
export const dropAsset = (id) => store.delete(id);
