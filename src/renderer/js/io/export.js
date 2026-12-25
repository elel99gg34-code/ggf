// 내보내기: PNG·JPG·WebP·PDF·GIF·동영상.  화면과 같은 렌더러를 쓰므로 보이는 그대로 나온다.
import { canvasToBlob, makeCanvas, nextFrame } from '../core/util.js';
import { overflow, renderPage } from '../core/render.js';
import { ready } from '../core/assets.js';
import { loadFontsFor } from '../core/fonts.js';
import { nodeBounds, unionBounds } from '../core/geometry.js';
import { onLibrary } from '../core/vector.js';
import { assetsOf } from './project.js';

const MAX_SIDE = 16000; const MAX_AREA = 200e6;
/** 너무 큰 그림이 되지 않는 가장 큰 배율 */
export const fitScale = (w, h, s) => Math.min(s, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h)));

/** 한 쪽을 캔버스에 그린다. region 은 페이지 좌표의 일부분, nodes 는 일부 요소만 */
export async function renderToCanvas(doc, page, { scale = 1, transparent = false, region = null, nodes = null, backdrop = null, cache = null } = {}) {
  const p = nodes ? { ...page, nodes } : page; await new Promise((r) => { onLibrary(r); setTimeout(r, 4000); }); await Promise.all([ready(assetsOf([p])), loadFontsFor(p.nodes)]);
  const r = region || { x: 0, y: 0, w: doc.width, h: doc.height }; const S = fitScale(r.w, r.h, scale); const c = makeCanvas(Math.max(1, Math.round(r.w * S)), Math.max(1, Math.round(r.h * S))); const g = c.getContext('2d');
  if (backdrop) { g.fillStyle = backdrop; g.fillRect(0, 0, c.width, c.height); }
  g.setTransform(S, 0, 0, S, -r.x * S, -r.y * S); renderPage(g, p, doc, { S, cache, exact: true, until: Infinity, noBg: transparent }); return c;
}
/** 고른 요소만 투명한 배경에 */
export function renderNodes(doc, page, nodes, matrix, scale) { const b = unionBounds(nodes.map((n) => { const q = nodeBounds(n, matrix); const m = overflow(n); return { x: q.x - m, y: q.y - m, w: q.w + m * 2, h: q.h + m * 2 }; })); return renderToCanvas(doc, page, { scale, transparent: true, nodes, region: b }).then(trimCanvas); }
/** 둘레의 빈 곳을 잘라낸다 */
export function trimCanvas(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const { width: w, height: h } = c; let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c; const o = makeCanvas(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(c, -x0, -y0); return o;
}

// ── 해상도(DPI) 표시: 인쇄 프로그램이 실제 크기를 알 수 있게 한다 ──
let crcTable = null;
function crc(bytes) { crcTable ||= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }); let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export async function withDpi(blob, dpi) {
  const b = new Uint8Array(await blob.arrayBuffer());
  if (blob.type === 'image/png') {
    const chunk = new Uint8Array(21); const v = new DataView(chunk.buffer); v.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); const ppm = Math.round(dpi / 0.0254); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1; v.setUint32(17, crc(chunk.subarray(4, 17)));
    return new Blob([b.subarray(0, 33), chunk, b.subarray(33)], { type: 'image/png' }); // 서명 8 + IHDR 25 바로 뒤에 넣는다
  }
  if (blob.type === 'image/jpeg' && b[6] === 0x4a && b[7] === 0x46) { b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 255; b[16] = dpi >> 8; b[17] = dpi & 255; return new Blob([b], { type: 'image/jpeg' }); }
  return blob;
}
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
export async function exportImage(doc, page, { format = 'png', scale = 1, quality = 0.92, transparent = false, region = null } = {}) {
  const c = await renderToCanvas(doc, page, { scale, region, transparent: transparent && format !== 'jpg', backdrop: format === 'jpg' ? '#ffffff' : null }); const blob = await canvasToBlob(c, MIME[format], format === 'png' ? undefined : quality);
  if (!blob) throw new Error('그림이 너무 커서 만들지 못했어요. 배율을 낮춰 주세요'); return withDpi(blob, Math.round((doc.dpi || 96) * scale));
}

export async function exportPdf(doc, pages, { scale = 2, quality = 0.93, onStep }) {
  const { PDFDocument } = await import('pdf-lib'); const pdf = await PDFDocument.create(); pdf.setTitle(doc.title); pdf.setCreator('GGF Studio'); pdf.setProducer('GGF Studio'); const k = 72 / (doc.dpi || 96);
  for (const [i, p] of pages.entries()) { onStep?.(i, pages.length); const c = await renderToCanvas(doc, p, { scale, backdrop: '#ffffff' }); const img = await pdf.embedJpg(new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', quality)).arrayBuffer())); const w = doc.width * k; const h = doc.height * k; pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h }); await nextFrame(); }
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}

// ── 움직이는 그림 ───────────────────────────────────────────────────────────
export const TRANSITIONS = { none: '없음', fade: '서서히', slide: '밀어내기', zoom: '확대', wipe: '닦아내기' };
/** a 에서 b 로 넘어가는 장면. t 0~1 */
export function paintTransition(g, a, b, t, kind) {
  const { width: W, height: H } = g.canvas; const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; g.globalAlpha = 1;
  if (kind === 'slide') { g.drawImage(a, -W * e, 0, W, H); g.drawImage(b, W * (1 - e), 0, W, H); return; }
  g.drawImage(a, 0, 0, W, H); g.save();
  if (kind === 'wipe') { g.beginPath(); g.rect(0, 0, W * e, H); g.clip(); g.drawImage(b, 0, 0, W, H); } else if (kind === 'zoom') { const s = 0.86 + 0.14 * e; g.globalAlpha = e; g.drawImage(b, (W * (1 - s)) / 2, (H * (1 - s)) / 2, W * s, H * s); } else { g.globalAlpha = e; g.drawImage(b, 0, 0, W, H); }
  g.restore();
}
async function frames(doc, pages, scale, onStep) { const out = []; for (const [i, p] of pages.entries()) { onStep?.(i, pages.length * 2); out.push(await renderToCanvas(doc, p, { scale, backdrop: '#ffffff' })); await nextFrame(); } return out; }

export async function exportGif(doc, pages, { width = 800, seconds = 1.5, transition = 'none', loop = true, onStep }) {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc'); const scale = Math.min(1, width / doc.width); const list = await frames(doc, pages, scale, onStep); const { width: W, height: H } = list[0]; const c = makeCanvas(W, H); const g = c.getContext('2d', { willReadFrequently: true }); const gif = GIFEncoder(); const total = list.length;
  const add = (delay) => { const { data } = g.getImageData(0, 0, W, H); const palette = quantize(data, 256); gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay, repeat: loop ? 0 : -1 }); };
  for (let i = 0; i < total; i++) {
    onStep?.(total + i, total * 2); g.globalAlpha = 1; g.drawImage(list[i], 0, 0); add(Math.round(seconds * 1000)); const next = list[i + 1] || (loop && total > 1 ? list[0] : null);
    if (transition !== 'none' && next) for (let k = 1; k <= 7; k++) { paintTransition(g, list[i], next, k / 8, transition); add(60); }
    await nextFrame();
  }
  gif.finish(); return new Blob([gif.bytes()], { type: 'image/gif' });
}
export const videoType = () => ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));
export async function exportVideo(doc, pages, { height = 1080, seconds = 3, transition = 'fade', onStep }) {
  const type = videoType(); if (!type) throw new Error('이 컴퓨터에서는 동영상을 만들 수 없어요. GIF로 내보내 주세요');
  const k = height / Math.min(doc.width, doc.height); const list = await frames(doc, pages, k, onStep); const c = makeCanvas(Math.round(list[0].width / 2) * 2, Math.round(list[0].height / 2) * 2); const g = c.getContext('2d'); g.drawImage(list[0], 0, 0, c.width, c.height); const stream = c.captureStream(30); const chunks = []; const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(24e6, c.width * c.height * 6) }); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); const over = new Promise((r) => { rec.onstop = r; });
  const change = transition === 'none' ? 0 : 0.6; const span = seconds + change; const total = list.length * seconds + (list.length - 1) * change; rec.start(500); const t0 = performance.now();
  await new Promise((resolve) => { const step = () => { const t = (performance.now() - t0) / 1000; if (t >= total) { resolve(); return; } const i = Math.min(list.length - 1, Math.floor(t / span)); const inside = t - i * span; onStep?.(list.length + (t / total) * list.length, list.length * 2); if (inside > seconds && list[i + 1]) paintTransition(g, list[i], list[i + 1], (inside - seconds) / change, transition); else { g.globalAlpha = 1; g.drawImage(list[i], 0, 0, c.width, c.height); } setTimeout(step, 1000 / 32); }; step(); });
  rec.stop(); await over; stream.getTracks().forEach((t) => t.stop()); return new Blob(chunks, { type: type.split(';')[0] });
}

/** 인쇄: 쪽마다 한 장씩 */
export async function printPages(doc, pages) {
  document.querySelector('.print-sheet')?.remove(); const sheet = document.createElement('div'); sheet.className = 'print-sheet'; const style = document.createElement('style'); const mm = (v) => (v * 25.4) / (doc.dpi || 96); style.textContent = `@page{size:${mm(doc.width).toFixed(1)}mm ${mm(doc.height).toFixed(1)}mm;margin:0}`; sheet.append(style);
  for (const p of pages) { const c = await renderToCanvas(doc, p, { scale: Math.max(1, 2 * ((doc.dpi || 96) < 200)), backdrop: '#ffffff' }); const img = new Image(); img.src = URL.createObjectURL(await canvasToBlob(c, 'image/jpeg', 0.94)); await img.decode(); sheet.append(img); }
  document.body.append(sheet); await nextFrame(); window.print(); setTimeout(() => { sheet.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src)); sheet.remove(); }, 60000);
}
