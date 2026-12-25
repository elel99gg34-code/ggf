// 사람·물건 찾기(오프라인 AI). 누른 점의 물체를 찾아 0~1 마스크를 돌려준다.
// 모델이 주는 마스크는 거칠어서, 사진의 밝기 경계에 맞춰 다시 다듬는다(가이드 필터).
import { makeCanvas } from './util.js';

const DIR = 'ai/'; let engine = null;
async function start() {
  const { InteractiveSegmenter } = await import('@mediapipe/tasks-vision');
  return InteractiveSegmenter.createFromOptions({ wasmLoaderPath: `${DIR}vision_wasm_internal.js`, wasmBinaryPath: `${DIR}vision_wasm_internal.wasm` }, { baseOptions: { modelAssetPath: `${DIR}magic_touch.tflite`, delegate: 'CPU' }, outputConfidenceMasks: true, outputCategoryMask: false });
}
const shrink = (src, side) => { const k = Math.min(1, side / Math.max(src.width, src.height)); const c = makeCanvas(Math.max(1, src.width * k), Math.max(1, src.height * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };

/** point = {x, y} (0~1). 원본 크기의 Float32Array 마스크를 돌려준다. 아무것도 못 찾으면 null */
export async function segment(canvas, point) {
  engine ||= start().catch((e) => { engine = null; throw e; });
  const tool = await engine; const small = shrink(canvas, 1024); let mask = null;
  tool.segment(small, { keypoint: point }, (r) => { const m = r.confidenceMasks?.at(-1); if (m) mask = { w: m.width, h: m.height, d: m.getAsFloat32Array().slice() }; });
  if (!mask) return null;
  let area = 0; for (const v of mask.d) if (v > 0.5) area++;
  if (area < mask.d.length * 0.0015 || area > mask.d.length * 0.985) return null;
  return refine(small, mask, canvas);
}

const box = (src, w, h, r) => {
  const tmp = new Float32Array(src.length); const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[o + x] = s / (2 * r + 1); s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
};
const luma = (d, n) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; return o; };
/** 작은 사진에서 a·b 를 구하고 큰 사진의 밝기에 적용한다 */
function refine(small, mask, full) {
  const { width: w, height: h } = small; const n = w * h; const I = luma(small.getContext('2d').getImageData(0, 0, w, h).data, n); const p = new Float32Array(n); const sx = mask.w / w; const sy = mask.h / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[y * w + x] = mask.d[Math.min(mask.h - 1, (y * sy) | 0) * mask.w + Math.min(mask.w - 1, (x * sx) | 0)];
  const r = Math.max(2, Math.round(Math.max(w, h) / 200)); const eps = 0.0008; const mI = box(I, w, h, r); const mP = box(p, w, h, r); const mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }; const cIP = box(mul(I, p), w, h, r); const cII = box(mul(I, I), w, h, r); const a = new Float32Array(n); const b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + eps); b[i] = mP[i] - a[i] * mI[i]; }
  const A = box(a, w, h, r); const B = box(b, w, h, r); const W = full.width; const H = full.height; const D = full.getContext('2d').getImageData(0, 0, W, H).data; const out = new Float32Array(W * H); const kx = w / W; const ky = h / H;
  for (let y = 0; y < H; y++) {
    const v = Math.min(h - 1.001, Math.max(0, (y + 0.5) * ky - 0.5)); const y0 = v | 0; const fy = v - y0; const y1 = Math.min(h - 1, y0 + 1);
    for (let x = 0; x < W; x++) {
      const u = Math.min(w - 1.001, Math.max(0, (x + 0.5) * kx - 0.5)); const x0 = u | 0; const fx = u - x0; const x1 = Math.min(w - 1, x0 + 1); const i = y * W + x; const q = (m) => (m[y0 * w + x0] * (1 - fx) + m[y0 * w + x1] * fx) * (1 - fy) + (m[y1 * w + x0] * (1 - fx) + m[y1 * w + x1] * fx) * fy; const L = (D[i * 4] * 0.299 + D[i * 4 + 1] * 0.587 + D[i * 4 + 2] * 0.114) / 255; const t = q(A) * L + q(B);
      out[i] = t <= 0.16 ? 0 : t >= 0.84 ? 1 : (t - 0.16) / 0.68; // 옅게 남는 얼룩과 속이 비치는 것을 없앤다
    }
  }
  return out;
}
