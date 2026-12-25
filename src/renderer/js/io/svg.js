// SVG 내보내기.  도형·선·그린 도형·스티커·아이콘은 벡터로, 글자·사진·효과가 든 것은 그림으로 넣는다.
import { blobToDataURL, canvasToBlob } from '../core/util.js';
import { overflow } from '../core/render.js';
import { isNone, mainColor } from '../core/fill.js';
import { darken, lighten, parseColor } from '../core/color.js';
import { shapeParts } from '../core/shapes.js';
import { dashArray, dashCap } from '../core/lines.js';
import { vectorOps, vectorSize } from '../core/vector.js';
import { qrPath } from '../core/widgets.js';
import { IDENTITY, nodeBounds, nodeMatrix } from '../core/geometry.js';
import { renderToCanvas } from './export.js';

const f = (v) => Number(v.toFixed(3)); const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const solid = (fill) => isNone(fill) || typeof fill === 'string' || fill.t === 'lin' || fill.t === 'rad';
const VECTOR = { shape: (n) => solid(n.fill) && solid(n.stroke?.c), path: (n) => solid(n.fill) && solid(n.stroke?.c), svg: () => true, qr: () => true, group: () => true };
const asVector = (n) => !!VECTOR[n.type]?.(n) && !n.shadow && !n.erase?.length;

/** 한 쪽을 SVG 글로 만든다 */
export async function exportSvg(doc, page) {
  const { width: W, height: H } = doc; const defs = []; let no = 0;
  const paint = (fill, w, h) => {
    if (isNone(fill)) return 'none'; if (typeof fill === 'string') { const { a } = parseColor(fill); return a < 1 ? `${fill.slice(0, 7)}" fill-opacity="${f(a)}` : fill; }
    const id = `g${++no}`; const stops = fill.s.map(([o, c]) => { const { a } = parseColor(c); return `<stop offset="${f(o)}" stop-color="${c.slice(0, 7)}"${a < 1 ? ` stop-opacity="${f(a)}"` : ''}/>`; }).join('');
    if (fill.t === 'lin') { const r = ((fill.a ?? 90) * Math.PI) / 180; const dx = Math.sin(r); const dy = -Math.cos(r); const L = Math.abs(w * dx) + Math.abs(h * dy); defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(w / 2 - (dx * L) / 2)}" y1="${f(h / 2 - (dy * L) / 2)}" x2="${f(w / 2 + (dx * L) / 2)}" y2="${f(h / 2 + (dy * L) / 2)}">${stops}</linearGradient>`); } else defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f(w * (fill.cx ?? 0.5))}" cy="${f(h * (fill.cy ?? 0.5))}" r="${f(Math.max(w, h) * (fill.r ?? 0.72))}">${stops}</radialGradient>`);
    return `url(#${id})`;
  };
  const strokeOf = (s, n) => { if (!s?.w || isNone(s.c)) return ''; const dash = dashArray(s.dash, s.w); return ` stroke="${paint(s.c, n.w, n.h).replace('fill-opacity', 'stroke-opacity')}" stroke-width="${f(s.w)}" stroke-linejoin="${s.join || 'round'}" stroke-linecap="${dashCap(s.dash, s.cap || 'round')}"${dash.length ? ` stroke-dasharray="${dash.map(f).join(' ')}"` : ''}`; };
  const shade = (n, k) => { if (n.fill2) return n.fill2; const c = mainColor(n.fill, '#8a8d94'); return k < 0 ? darken(c, -k) : lighten(c, k); };
  const body = {
    shape: (n) => shapeParts(n.shape, n.w, n.h, n.p).map((p) => {
      if (p.stroke) return isNone(n.fill) && !n.stroke ? '' : `<path d="${p.d}" fill="none" stroke="${p.color || shade(n, p.shade ?? -0.3)}" stroke-width="${f(p.stroke * Math.min(n.w, n.h))}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const c = isNone(n.fill) ? 'none' : p.main ? paint(n.fill, n.w, n.h) : p.color || shade(n, p.shade ?? -0.2); return `<path d="${p.d}" fill="${c}"${p.rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${p.main ? strokeOf(n.stroke, n) : ''}/>`;
    }).join(''),
    path: (n) => { const k = [n.w / (n.vw || 1), n.h / (n.vh || 1)]; const s = Math.sqrt(k[0] * k[1]) || 1; return `<path transform="scale(${f(k[0])} ${f(k[1])})" d="${n.d}" fill="${paint(n.fill, n.vw, n.vh)}"${n.rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${strokeOf(n.stroke && { ...n.stroke, w: n.stroke.w / s }, n)}/>`; },
    svg: (n) => { const size = vectorSize(n.ref); const col = (c) => (c === 'currentColor' ? n.fill || '#1c1c1f' : n.colors?.[c] || c); return `<g transform="scale(${f(n.w / size)} ${f(n.h / size)})">${(vectorOps(n.ref) || []).map((o) => `<path d="${o.d}" fill="${o.fill && o.fill !== 'none' ? col(o.fill) : 'none'}"${o.rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${o.fo * o.op < 1 ? ` fill-opacity="${f(o.fo * o.op)}"` : ''}${o.stroke && o.stroke !== 'none' ? ` stroke="${col(o.stroke)}" stroke-width="${f(o.stroke === 'currentColor' ? n.sw || o.sw : o.sw)}" stroke-linecap="${o.cap}" stroke-linejoin="${o.join}"${o.op < 1 ? ` stroke-opacity="${f(o.op)}"` : ''}` : ''}${o.m ? ` transform="matrix(${o.m.map(f).join(' ')})"` : ''}/>`).join('')}</g>`; },
    qr: (n) => { const q = qrPath(n); return `${isNone(n.bg) ? '' : `<rect width="${f(n.w)}" height="${f(n.h)}" fill="${paint(n.bg, n.w, n.h)}"/>`}${q ? `<path d="${q}" fill="${paint(n.fill, n.w, n.h)}" fill-rule="evenodd"/>` : ''}`; },
  };
  /** 그림으로 굳혀 넣기: 회전까지 반영한 상자를 2배로 그린다 */
  const raster = async (n, parent) => { const b = nodeBounds(n, parent); const m = overflow(n); const x = Math.max(-W, b.x - m); const y = Math.max(-H, b.y - m); const region = { x, y, w: Math.min(W * 3, b.w + m * 2), h: Math.min(H * 3, b.h + m * 2) }; const holder = { ...page, bg: 'none', photo: undefined, nodes: [n] }; const s = Math.max(1, Math.min(2, 4000 / Math.max(region.w, region.h))); const c = await renderToCanvas(doc, holder, { scale: s, transparent: true, region }); return `<image x="${f(region.x)}" y="${f(region.y)}" width="${f(region.w)}" height="${f(region.h)}" href="${await blobToDataURL(await canvasToBlob(c, 'image/png'))}"/>`; };
  const visit = async (n) => {
    if (n.hidden) return ''; const style = `${(n.opacity ?? 1) < 1 ? ` opacity="${f(n.opacity)}"` : ''}${n.blend ? ` style="mix-blend-mode:${n.blend}"` : ''}`;
    if (!asVector(n)) return n.opacity < 1 || n.blend ? `<g${style}>${await raster({ ...n, opacity: 1, blend: undefined }, IDENTITY)}</g>` : raster(n, IDENTITY);
    const m = nodeMatrix(n); let inner; if (n.type === 'group') { inner = ''; for (const c of n.children) inner += await visit(c); } else inner = body[n.type](n); return `<g transform="matrix(${m.map(f).join(' ')})"${style}>${inner}</g>`;
  };
  await renderToCanvas(doc, page, { scale: 0.1 }); let out = '';
  if (page.photo || !solid(page.bg)) out += `<image width="${W}" height="${H}" href="${await blobToDataURL(await canvasToBlob(await renderToCanvas(doc, { ...page, nodes: [] }, { scale: 1 }), 'image/jpeg', 0.92))}"/>`; else if (!isNone(page.bg)) out += `<rect width="${W}" height="${H}" fill="${paint(page.bg, W, H)}"/>`;
  for (const n of page.nodes) out += await visit(n);
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>${esc(doc.title)}</title>${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${out}</svg>`], { type: 'image/svg+xml' });
}
