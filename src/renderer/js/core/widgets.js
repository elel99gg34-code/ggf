// 표·차트·QR·바코드 그리기
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { isNone, toStyle } from './fill.js';
import { readableOn } from './color.js';
import { fontString } from './text.js';
import { roundRect, ellipsePath } from './shapes.js';

// 색각 이상자도 구별되는지 검증된 순서의 8색
export const CHART_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

// ── 표 ──────────────────────────────────────────────────────────────────────
/** 칸 하나의 위치와 서식 */
export function cellBox(n, r, c) {
  const cw = n.cw || Array(n.cols).fill(1 / n.cols); const rh = n.rh || Array(n.rows).fill(1 / n.rows);
  const sum = (a, k) => a.slice(0, k).reduce((p, v) => p + v, 0);
  return { x: sum(cw, c) * n.w, y: sum(rh, r) * n.h, w: cw[c] * n.w, h: rh[r] * n.h };
}
export function cellStyle(n, r, c) {
  const cell = n.cells[r]?.[c] || { t: '' }; const isHead = r === 0 && !isNone(n.head);
  return {
    text: cell.t, bold: cell.bold ?? isHead, align: cell.align || n.align,
    bg: cell.bg || (isHead ? n.head : n.zebra && r % 2 === 0 && !isNone(n.zebra) ? n.zebra : n.fill),
    color: cell.color || (isHead ? n.headColor : n.color),
  };
}
/** 칸 너비에 맞춰 글을 줄로 나눈다 */
export function wrapCell(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/(?<=\s)/)) {
      if (ctx.measureText(line + word.trimEnd()).width <= maxW || !line) line += word; else { out.push(line.trimEnd()); line = word; }
      while (ctx.measureText(line.trimEnd()).width > maxW && line.trimEnd().length > 1) {
        let k = line.length - 1;
        while (k > 1 && ctx.measureText(line.slice(0, k)).width > maxW) k--;
        out.push(line.slice(0, k)); line = line.slice(k);
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}
export function paintTable(ctx, n, S, editing) {
  const pad = n.size * 0.5;
  for (let r = 0; r < n.rows; r++) for (let c = 0; c < n.cols; c++) {
    const b = cellBox(n, r, c); const st = cellStyle(n, r, c);
    if (!isNone(st.bg)) { ctx.fillStyle = toStyle(ctx, st.bg, b.x, b.y, b.w, b.h, S); ctx.fillRect(b.x, b.y, b.w + 0.3, b.h + 0.3); }
    if (!st.text || (editing && editing.r === r && editing.c === c)) continue;
    ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    ctx.font = fontString({ font: n.font, weight: st.bold ? Math.max(700, n.weight) : n.weight }, n.size);
    ctx.fillStyle = st.color; ctx.textBaseline = 'middle'; ctx.textAlign = st.align;
    const lines = wrapCell(ctx, st.text, b.w - pad * 2); const lh = n.size * 1.3;
    const x = st.align === 'left' ? b.x + pad : st.align === 'right' ? b.x + b.w - pad : b.x + b.w / 2;
    lines.forEach((t, i) => ctx.fillText(t, x, b.y + b.h / 2 + (i - (lines.length - 1) / 2) * lh + n.size * 0.04));
    ctx.restore();
  }
  if (n.line?.w) {
    ctx.strokeStyle = n.line.c; ctx.lineWidth = n.line.w; ctx.beginPath();
    for (let r = 0; r <= n.rows; r++) { const y = r === n.rows ? n.h : cellBox(n, r, 0).y; ctx.moveTo(0, y); ctx.lineTo(n.w, y); }
    for (let c = 0; c <= n.cols; c++) { const x = c === n.cols ? n.w : cellBox(n, 0, c).x; ctx.moveTo(x, 0); ctx.lineTo(x, n.h); }
    ctx.lineCap = 'square'; ctx.stroke();
  }
}

// ── 차트 ────────────────────────────────────────────────────────────────────
export const CHART_KINDS = { bar: '세로 막대', hbar: '가로 막대', line: '꺾은선', area: '영역', pie: '원', donut: '도넛' };
const niceMax = (v) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (v <= k * p + 1e-9) return k * p; return 10 * p; };
const fmt = (v) => (Math.abs(v) >= 1e8 ? `${+(v / 1e8).toFixed(1)}억` : Math.abs(v) >= 1e4 * 10 ? `${+(v / 1e4).toFixed(1)}만` : (+v.toFixed(2)).toLocaleString('ko-KR'));
/** 조각이 8개를 넘으면 나머지를 '기타'로 묶는다 */
function slices(data) {
  const d = data.filter((v) => v.value > 0);
  return d.length <= 8 ? d : [...d.slice(0, 7), { label: '기타', value: d.slice(7).reduce((s, v) => s + v.value, 0) }];
}
export function paintChart(ctx, n) {
  const { w, h } = n; const u = Math.min(w / 600, h / 400); const ink = n.color; const muted = `${ink.slice(0, 7)}b3`; const hair = `${ink.slice(0, 7)}26`;
  const cols = n.colors?.length ? n.colors : CHART_COLORS;
  const data = n.data.map((d) => ({ label: String(d.label ?? ''), value: Number(d.value) || 0 }));
  const font = (px, weight = 500) => { ctx.font = fontString({ font: n.font, weight }, px * u); };
  let top = 0;
  if (n.title) { font(24, 700); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(n.title, 0, 0, w); top = 44 * u; }
  if (!data.length) return;
  if (n.kind === 'pie' || n.kind === 'donut') {
    const parts = slices(data); const total = parts.reduce((s, d) => s + d.value, 0) || 1; const R = Math.min(w * 0.6, h - top) / 2; const cx = R; const cy = top + (h - top) / 2; let a = -Math.PI / 2;
    const gap = 2 * u;
    parts.forEach((d, i) => {
      const e = a + (d.value / total) * Math.PI * 2; const mid = (a + e) / 2; const inner = n.kind === 'donut' ? R * 0.6 : 0;
      ctx.save(); ctx.fillStyle = cols[i % cols.length]; ctx.beginPath();
      const g = parts.length > 1 ? gap / 2 : 0; const ga = Math.min((e - a) / 3, g / R); const gi = inner ? Math.min((e - a) / 3, g / inner) : 0;
      ctx.arc(cx, cy, R, a + ga, e - ga); if (inner) ctx.arc(cx, cy, inner, e - gi, a + gi, true); else ctx.lineTo(cx + Math.cos(mid) * g, cy + Math.sin(mid) * g);
      ctx.closePath(); ctx.fill(); ctx.restore();
      const pct = Math.round((d.value / total) * 100);
      if (n.values && pct >= 6) { font(17, 700); ctx.fillStyle = readableOn(cols[i % cols.length]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const rr = inner ? (R + inner) / 2 : R * 0.66; ctx.fillText(`${pct}%`, cx + Math.cos(mid) * rr, cy + Math.sin(mid) * rr); }
      a = e;
    });
    const lx = R * 2 + 28 * u; const row = Math.min(32 * u, (h - top) / parts.length); let y = cy - (row * parts.length) / 2 + row / 2;
    parts.forEach((d, i) => { ctx.fillStyle = cols[i % cols.length]; ctx.fill(new Path2D(roundRect(lx, y - 6 * u, 12 * u, 12 * u, 3 * u))); font(18, 500); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const small = n.values && Math.round((d.value / total) * 100) < 6 ? ` ${Math.round((d.value / total) * 100)}%` : ''; ctx.fillText(d.label + small, lx + 20 * u, y, Math.max(20, w - lx - 20 * u)); y += row; });
    return;
  }
  const max = niceMax(Math.max(...data.map((d) => d.value), 0)); const color = cols[0]; font(16);
  if (n.kind === 'hbar') {
    const lw = Math.min(w * 0.34, Math.max(...data.map((d) => ctx.measureText(d.label).width)) + 14 * u); const vw = n.values ? Math.max(...data.map((d) => ctx.measureText(fmt(d.value)).width)) + 12 * u : 4 * u;
    const pw = w - lw - vw; const slot = (h - top) / data.length; const t = Math.min((n.bar || 26) * u, slot * 0.72);
    data.forEach((d, i) => { const y = top + slot * (i + 0.5); const len = Math.max(1, (pw * Math.max(0, d.value)) / max); ctx.fillStyle = color; const r = Math.min(4 * u, len / 2, t / 2); ctx.beginPath(); ctx.moveTo(lw, y - t / 2); ctx.lineTo(lw + len - r, y - t / 2); ctx.quadraticCurveTo(lw + len, y - t / 2, lw + len, y - t / 2 + r); ctx.lineTo(lw + len, y + t / 2 - r); ctx.quadraticCurveTo(lw + len, y + t / 2, lw + len - r, y + t / 2); ctx.lineTo(lw, y + t / 2); ctx.fill(); font(17, 500); ctx.fillStyle = ink; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillText(d.label, lw - 12 * u, y, lw - 12 * u); if (n.values) { font(17, 700); ctx.textAlign = 'left'; ctx.fillText(fmt(d.value), lw + len + 8 * u, y); } });
    ctx.strokeStyle = muted; ctx.lineWidth = u; ctx.beginPath(); ctx.moveTo(lw, top); ctx.lineTo(lw, h); ctx.stroke();
    return;
  }
  const ticks = 4; const showAxis = n.grid; const lw = showAxis ? Math.max(...Array.from({ length: ticks + 1 }, (_, i) => ctx.measureText(fmt((max * i) / ticks)).width)) + 12 * u : 0; const bottom = h - 30 * u; const y0 = top + 26 * u; const X = (i) => lw + ((w - lw) * (i + 0.5)) / data.length; const Y = (v) => bottom - ((bottom - y0) * Math.max(0, v)) / max;
  if (showAxis) { ctx.strokeStyle = hair; ctx.lineWidth = u; ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; for (let i = 0; i <= ticks; i++) { const v = (max * i) / ticks; ctx.beginPath(); ctx.moveTo(lw, Y(v)); ctx.lineTo(w, Y(v)); ctx.stroke(); ctx.fillText(fmt(v), lw - 10 * u, Y(v)); } }
  font(17, 500); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const slot = (w - lw) / data.length; data.forEach((d, i) => ctx.fillText(d.label, X(i), bottom + 10 * u, slot * 0.96));
  if (n.kind === 'bar') {
    const t = Math.min((n.bar || 26) * u, slot * 0.72);
    data.forEach((d, i) => { const y = Y(d.value); const r = Math.min(4 * u, (bottom - y) / 2, t / 2); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(X(i) - t / 2, bottom); ctx.lineTo(X(i) - t / 2, y + r); ctx.quadraticCurveTo(X(i) - t / 2, y, X(i) - t / 2 + r, y); ctx.lineTo(X(i) + t / 2 - r, y); ctx.quadraticCurveTo(X(i) + t / 2, y, X(i) + t / 2, y + r); ctx.lineTo(X(i) + t / 2, bottom); ctx.fill(); if (n.values) { font(17, 700); ctx.fillStyle = ink; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(d.value), X(i), y - 6 * u); } });
  } else {
    const line = new Path2D(); data.forEach((d, i) => line[i ? 'lineTo' : 'moveTo'](X(i), Y(d.value)));
    if (n.kind === 'area') { const fill = new Path2D(line); fill.lineTo(X(data.length - 1), bottom); fill.lineTo(X(0), bottom); fill.closePath(); ctx.save(); ctx.globalAlpha *= 0.14; ctx.fillStyle = color; ctx.fill(fill); ctx.restore(); }
    ctx.strokeStyle = color; ctx.lineWidth = 3 * u; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(line);
    const best = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
    data.forEach((d, i) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X(i), Y(d.value), 5 * u, 0, 7); ctx.fill(); if (n.values && (i === best || i === data.length - 1)) { font(17, 700); ctx.fillStyle = ink; ctx.textAlign = i === data.length - 1 && data.length > 1 ? 'right' : 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(d.value), i === data.length - 1 && data.length > 1 ? X(i) + 8 * u : X(i), Y(d.value) - 10 * u); } });
  }
  ctx.strokeStyle = muted; ctx.lineWidth = u; ctx.beginPath(); ctx.moveTo(lw, bottom); ctx.lineTo(w, bottom); ctx.stroke();
}

// ── QR ──────────────────────────────────────────────────────────────────────
const qrMemo = new Map();
function qrModules(text) {
  if (!qrMemo.has(text)) {
    let q = null;
    try { const m = QRCode.create(text || ' ', { errorCorrectionLevel: 'M' }).modules; q = { size: m.size, get: (r, c) => r >= 0 && c >= 0 && r < m.size && c < m.size && !!m.get(r, c) }; } catch { q = null; }
    if (qrMemo.size > 40) qrMemo.clear();
    qrMemo.set(text, q);
  }
  return qrMemo.get(text);
}
export const qrFits = (text) => !!qrModules(text);
export function qrPath(n) {
  const q = qrModules(n.text); if (!q) return '';
  const quiet = 4; // 규격이 정한 둘레 여백
  const k = Math.min(n.w, n.h) / (q.size + quiet * 2); const ox = (n.w - k * q.size) / 2; const oy = (n.h - k * q.size) / 2; let d = '';
  const eye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= q.size - 7) || (r >= q.size - 7 && c < 7);
  for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) {
    if (!q.get(r, c)) continue;
    const x = ox + c * k; const y = oy + r * k;
    if (n.style === 'dot' && !eye(r, c)) d += ellipsePath(x + k * 0.06, y + k * 0.06, k * 0.88, k * 0.88);
    else if (n.style === 'round' && !eye(r, c)) { const L = q.get(r, c - 1); const R = q.get(r, c + 1); if (L) continue; let e = c; while (q.get(r, e + 1) && !eye(r, e + 1)) e++; d += roundRect(x, y + k * 0.05, k * (e - c + 1), k * 0.9, k * 0.45); if (!R && e === c) continue; }
    else d += roundRect(x, y, k + 0.02, k + 0.02, 0);
  }
  return d;
}
export function paintQR(ctx, n, S) {
  if (!isNone(n.bg)) { ctx.fillStyle = toStyle(ctx, n.bg, 0, 0, n.w, n.h, S); ctx.fill(new Path2D(roundRect(0, 0, n.w, n.h, Math.min(n.w, n.h) * 0.03))); }
  ctx.fillStyle = toStyle(ctx, n.fill, 0, 0, n.w, n.h, S);
  const d = qrPath(n);
  if (d) ctx.fill(new Path2D(d)); else { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${n.w * 0.07}px Pretendard`; ctx.fillText('내용이 너무 길어요', n.w / 2, n.h / 2); }
}

// ── 바코드 ───────────────────────────────────────────────────────────────────
export const BARCODE_FORMATS = { CODE128: '일반 (CODE128)', EAN13: '상품 (EAN-13)', EAN8: '상품 짧은형 (EAN-8)', UPC: '북미 상품 (UPC)', CODE39: 'CODE39', ITF14: '물류 상자 (ITF-14)' };
export function encodeBarcode(text, format) {
  const o = {}; let ok = true;
  try { JsBarcode(o, String(text), { format, flat: true, valid: (v) => { ok = v; } }); } catch { ok = false; }
  return ok && o.encodings ? { bits: o.encodings.map((e) => e.data).join(''), text: o.encodings.map((e) => e.text || '').join('') || String(text) } : null;
}
export function paintBarcode(ctx, n, S) {
  if (!isNone(n.bg)) { ctx.fillStyle = toStyle(ctx, n.bg, 0, 0, n.w, n.h, S); ctx.fillRect(0, 0, n.w, n.h); }
  ctx.fillStyle = toStyle(ctx, n.fill, 0, 0, n.w, n.h, S);
  const e = encodeBarcode(n.text, n.format); const pad = n.w * 0.05; const lab = n.label ? n.h * 0.2 : 0;
  if (!e) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${n.h * 0.13}px Pretendard`; ctx.fillText('이 형식에 맞지 않는 번호예요', n.w / 2, n.h / 2, n.w * 0.9); return; }
  const k = (n.w - pad * 2) / e.bits.length; const h = n.h - pad - lab - (lab ? pad * 0.4 : pad);
  for (let i = 0; i < e.bits.length;) { if (e.bits[i] !== '1') { i++; continue; } let j = i; while (e.bits[j] === '1') j++; ctx.fillRect(pad + i * k, pad, (j - i) * k, h); i = j; }
  if (lab) { ctx.font = `500 ${lab * 0.86}px "IBM Plex Sans KR",Pretendard,monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText([...e.text].join('\u2009'), n.w / 2, n.h - pad * 0.5 - lab / 2, n.w - pad * 2); }
}
