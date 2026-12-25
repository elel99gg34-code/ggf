// 글자 배치(줄바꿈·정렬·휘기·세로쓰기)와 커서 위치 계산, 기본 그리기.
// 화려한 효과는 textfx.js 가 맡는다.
import { graphemes, makeCanvas } from './util.js';
import { toStyle } from './fill.js';
import { apply, nodeMatrix } from './geometry.js';

const FALLBACK = '"Noto Sans KR","Segoe UI Emoji","Noto Color Emoji","Malgun Gothic",sans-serif';
export const fontString = (st, size) => `${st.italic ? 'italic ' : ''}${st.weight || 400} ${size}px "${st.font}",${FALLBACK}`;

const meter = makeCanvas(8, 8).getContext('2d');
meter.fontKerning = 'normal';
meter.textRendering = 'geometricPrecision';

// 글꼴이 뒤늦게 로드되면 예전 측정값을 버리고, 그 글꼴을 쓰는 요소만 다시 그리게 한다
const revs = new Map(); const uses = new WeakMap();
const widths = new Map();
export function bumpFonts(families) { for (const f of families) revs.set(f, (revs.get(f) || 0) + 1); widths.clear(); layouts = new WeakMap(); }
function fontsIn(n) {
  let l = uses.get(n); if (l) return l; const set = new Set(['Noto Sans KR', 'Pretendard']);
  const visit = (k) => { if (k.font) set.add(k.font); for (const s of k.spans || []) if (s.font) set.add(s.font); for (const d of k.fx?.deco || []) if (d.font) set.add(d.font); k.children?.forEach(visit); };
  visit(n); l = [...set]; uses.set(n, l); return l;
}
/** 요소가 쓰는 글꼴이 새로 도착하면 커지는 번호 */
export const fontRev = (n) => fontsIn(n).reduce((t, f) => t + (revs.get(f) || 0), 0);

function charWidth(ch, st, size) {
  const key = `${st.italic ? 'i' : ''}${st.weight}|${st.font}`;
  let m = widths.get(key);
  if (!m) widths.set(key, (m = new Map()));
  let w = m.get(ch);
  if (w === undefined) {
    meter.font = fontString(st, 100);
    meter.letterSpacing = '0px';
    meter.wordSpacing = '0px';
    w = meter.measureText(ch).width / 100;
    m.set(ch, w);
  }
  return w * size;
}
function runWidth(t, st, size, ls) {
  meter.font = fontString(st, size);
  meter.letterSpacing = `${ls}px`;
  meter.wordSpacing = '0px';
  return meter.measureText(t).width;
}

// ── 글자별 서식(부분 색·굵기) ───────────────────────────────────────────────
const STYLE_KEYS = ['font', 'weight', 'italic', 'underline', 'strike', 'fill', 'hl'];
const baseStyle = (n) => ({ font: n.font, weight: n.weight, italic: !!n.italic, underline: !!n.underline, strike: !!n.strike, fill: null, hl: null });
/** 글을 서식이 같은 구간으로 나눈다 → [{ s, e, st }] */
function segments(n) {
  const len = n.text.length;
  const base = baseStyle(n);
  if (!n.spans?.length) return [{ s: 0, e: len, st: base }];
  const cuts = new Set([0, len]);
  for (const sp of n.spans) { cuts.add(Math.min(len, sp.s)); cuts.add(Math.min(len, sp.e)); }
  const at = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < at.length - 1; i++) {
    const st = { ...base };
    for (const sp of n.spans) if (sp.s <= at[i] && sp.e >= at[i + 1]) for (const k of STYLE_KEYS) if (sp[k] !== undefined) st[k] = sp[k];
    out.push({ s: at[i], e: at[i + 1], st });
  }
  return out.length ? out : [{ s: 0, e: len, st: base }];
}

/** [s,e) 구간에 서식을 덧입힌 새 spans */
export function applySpan(spans = [], s, e, patch) {
  if (e <= s) return spans;
  const cuts = new Set([s, e]);
  for (const sp of spans) { cuts.add(sp.s); cuts.add(sp.e); }
  const at = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < at.length - 1; i++) {
    const [a, b] = [at[i], at[i + 1]];
    let st = {};
    for (const sp of spans) if (sp.s <= a && sp.e >= b) { const { s: _s, e: _e, ...rest } = sp; st = { ...st, ...rest }; }
    if (a >= s && b <= e) st = { ...st, ...patch };
    for (const k of Object.keys(st)) if (st[k] === undefined || st[k] === null) delete st[k];
    if (!Object.keys(st).length) continue;
    const prev = out[out.length - 1];
    if (prev && prev.e === a && JSON.stringify({ ...prev, s: 0, e: 0 }) === JSON.stringify({ s: 0, e: 0, ...st })) prev.e = b;
    else out.push({ s: a, e: b, ...st });
  }
  return out;
}
/** 글이 바뀐 만큼 서식 구간을 밀거나 줄인다 */
export function shiftSpans(spans, before, after) {
  if (!spans?.length || before === after) return spans;
  let p = 0;
  while (p < before.length && p < after.length && before[p] === after[p]) p++;
  let q = 0;
  while (q < before.length - p && q < after.length - p && before[before.length - 1 - q] === after[after.length - 1 - q]) q++;
  const cut = before.length - q; // before 의 [p, cut) 가 after 의 [p, cut + delta) 로 바뀌었다
  const delta = after.length - before.length;
  // 바뀐 부분 앞은 그대로, 뒤는 길이 차이만큼 밀고, 안에 걸친 끝은 새 글의 끝에 붙인다.
  // 구간 바로 뒤에 이어 쓰면(순수 삽입) 끝이 함께 밀려서 그 서식을 물려받는다.
  const move = (i) => {
    if (i < p || (i === p && cut > p)) return i;
    return i >= cut ? i + delta : cut + delta;
  };
  return spans.map((sp) => ({ ...sp, s: move(sp.s), e: move(sp.e) })).filter((sp) => sp.e > sp.s);
}
export function styleAt(n, i) {
  const seg = segments(n).find((g) => i >= g.s && i < g.e) || segments(n).at(-1);
  return seg.st;
}

// ── 배치 ───────────────────────────────────────────────────────────────────
let layouts = new WeakMap();
const boxesOf = (fx) => (fx?.box ? (Array.isArray(fx.box) ? fx.box : [fx.box]) : []);
/** 글자 배경 상자의 안쪽 여백(px) */
function padding(n) {
  let px = 0; let py = 0;
  for (const b of boxesOf(n.fx)) { px = Math.max(px, b.px || 0); py = Math.max(py, b.py || 0); }
  return { x: px * n.size, y: py * n.size };
}
const isSpace = (c) => c === ' ' || c === '\t' || c === '\u3000';

export function displayText(n) {
  if (!n.caps) return n.text;
  const up = n.text.toUpperCase();
  return up.length === n.text.length ? up : n.text;
}

export function layoutText(n) {
  const hit = layouts.get(n);
  if (hit) return hit;
  const L = compute(n);
  layouts.set(n, L);
  return L;
}

function compute(n) {
  const text = displayText(n);
  const { size } = n;
  const ls = (n.ls || 0) * size;
  const lineH = size * (n.lh || 1.3);
  const pad = padding(n);
  const segs = segments(n);
  const styleOf = (i) => { for (const g of segs) if (i < g.e) return g.st; return segs[segs.length - 1].st; };
  meter.font = fontString(segs[0].st, size);
  const fm = meter.measureText('가Hg');
  const asc = fm.fontBoundingBoxAscent; const desc = fm.fontBoundingBoxDescent;
  const base = { size, ls, lineH, pad, asc, desc, text, n };
  if (n.vertical) return vertical(n, base, styleOf);

  const maxW = n.autoW ? Infinity : Math.max(size * 0.6, n.w - pad.x * 2);
  const ranges = [];
  let start = 0;
  for (const para of text.split('\n')) {
    const end = start + para.length;
    if (maxW === Infinity) ranges.push({ s: start, e: end, last: true });
    else {
      let from = start; let w = 0; let brk = -1;
      for (const g of graphemes(para)) {
        const i = start + g.s;
        const cw = charWidth(g.t, styleOf(i), size) + ls;
        if (w + cw - ls > maxW + 0.01 && i > from && !isSpace(g.t)) {
          const cut = brk > from ? brk : i;
          ranges.push({ s: from, e: cut, last: false });
          from = cut; brk = -1; w = 0;
          for (const q of graphemes(text.slice(cut, i))) w += charWidth(q.t, styleOf(cut + q.s), size) + ls;
        }
        w += cw;
        if (isSpace(g.t)) brk = i + g.t.length;
      }
      ranges.push({ s: from, e: end, last: true });
    }
    start = end + 1;
  }
  const lines = ranges.map((r) => {
    const runs = []; let x = 0;
    const visEnd = r.s + text.slice(r.s, r.e).trimEnd().length;
    let vis = 0;
    for (const g of segs) {
      const s = Math.max(g.s, r.s); const e = Math.min(g.e, r.e);
      if (e <= s) continue;
      const t = text.slice(s, e);
      const w = runWidth(t, g.st, size, ls);
      if (visEnd > s) vis = x + (visEnd >= e ? w : runWidth(text.slice(s, visEnd), g.st, size, ls));
      runs.push({ s, e, t, st: g.st, x, w });
      x += w;
    }
    return { ...r, runs, w: Math.max(0, vis - (vis ? ls : 0)) };
  });
  const innerW = maxW === Infinity ? Math.max(size * 0.3, ...lines.map((l) => l.w)) : maxW;
  lines.forEach((l, i) => {
    const free = innerW - l.w;
    l.x = pad.x + (n.align === 'center' ? free / 2 : n.align === 'right' ? free : 0);
    l.top = pad.y + i * lineH;
    l.y = l.top + (lineH - asc - desc) / 2 + asc;
    l.ws = 0;
    if (n.align === 'justify' && !l.last) {
      const gaps = (text.slice(l.s, l.e).trimEnd().match(/ /g) || []).length;
      if (gaps) l.ws = free / gaps;
    }
    let shift = 0;
    for (const r of l.runs) {
      r.x += l.x + shift;
      if (l.ws) { const k = (r.t.match(/ /g) || []).length * l.ws; shift += k; r.w += k; }
    }
  });
  const L = { ...base, lines, w: innerW + pad.x * 2, h: lines.length * lineH + pad.y * 2, inner: { x: pad.x, y: pad.y, w: innerW, h: lines.length * lineH } };
  if (n.bend || n.fx?.chars) toGlyphs(n, L);
  return L;
}

/** 글자마다 따로 자리·각도를 줘야 할 때 쓰는 낱글자 목록을 만든다 */
function toGlyphs(n, L) {
  const { size, ls, lineH } = L;
  const glyphs = [];
  const chars = n.fx?.chars;
  let order = 0;
  L.lines.forEach((l, li) => {
    for (const r of l.runs) {
      for (const g of graphemes(r.t)) {
        const x = r.x + runWidth(r.t.slice(0, g.s), r.st, size, ls) + l.ws * (r.t.slice(0, g.s).match(/ /g) || []).length;
        const w = charWidth(g.t, r.st, size);
        const o = { s: r.s + g.s, e: r.s + g.s + g.t.length, t: g.t, st: r.st, x: x + w / 2, y: l.y, w, r: 0, k: 1, line: li, i: order, blank: !g.t.trim() };
        if (chars && !o.blank) {
          const pick = (a, d) => (a?.length ? a[order % a.length] : d);
          o.r = (pick(chars.rot, 0) * Math.PI) / 180;
          o.y += pick(chars.dy, 0) * size + (chars.wave ? Math.sin(order * chars.wave[1]) * chars.wave[0] * size : 0) + (chars.step ? -order * chars.step * size : 0);
          o.k = pick(chars.sc, 1);
          o.color = pick(chars.colors, null);
        }
        if (!o.blank) order++;
        glyphs.push(o);
      }
    }
  });
  if (n.bend) {
    const longest = Math.max(size, ...L.lines.map((l) => l.w));
    const up = n.bend > 0;
    const R = n.arcR ? n.arcR * size : longest / (Math.min(0.999, Math.abs(n.bend) / 100) * Math.PI * 2);
    const mid = L.pad.x + L.inner.w / 2;
    for (const g of glyphs) {
      const l = L.lines[g.line];
      const rr = Math.max(size * 0.2, up ? R - g.line * lineH : R + g.line * lineH);
      const cy = up ? L.lines[0].y + R : L.lines[0].y - R;
      const a = (g.x - mid) / rr;
      const lift = g.y - l.y;
      const q = up ? rr - lift : rr + lift;
      g.x = mid + Math.sin(a) * q;
      g.y = up ? cy - Math.cos(a) * q : cy + Math.cos(a) * q;
      g.r += up ? a : -a;
    }
  }
  L.glyphs = glyphs;
  if (n.bend) shrinkWrap(L);
}
/** 휘어진 글자의 실제 바깥 상자에 맞춰 원점을 옮긴다 */
function shrinkWrap(L) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const a = L.size * 0.86; const d = L.size * 0.2;
  for (const g of L.glyphs) {
    if (g.blank) continue;
    const c = Math.cos(g.r); const s = Math.sin(g.r);
    for (const [px, py] of [[-g.w / 2, -a], [g.w / 2, -a], [g.w / 2, d], [-g.w / 2, d]]) {
      const x = g.x + px * c - py * s; const y = g.y + px * s + py * c;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (x0 === Infinity) return;
  for (const g of L.glyphs) { g.x += L.pad.x - x0; g.y += L.pad.y - y0; }
  L.inner = { x: L.pad.x, y: L.pad.y, w: x1 - x0, h: y1 - y0 };
  L.w = x1 - x0 + L.pad.x * 2;
  L.h = y1 - y0 + L.pad.y * 2;
}

function vertical(n, base, styleOf) {
  const { size, ls, lineH, pad, asc, desc, text } = base;
  const adv = size * 1.08 + ls;
  const cols = []; let start = 0;
  for (const para of text.split('\n')) {
    cols.push(graphemes(para).map((g) => ({ s: start + g.s, t: g.t })));
    start += para.length + 1;
  }
  const rows = Math.max(1, ...cols.map((c) => c.length));
  const h = rows * adv - ls; const w = cols.length * lineH;
  const glyphs = []; const lines = []; let order = 0; const chars = n.fx?.chars; start = 0;
  cols.forEach((col, ci) => {
    const x = pad.x + w - (ci + 0.5) * lineH;
    const free = h - (col.length * adv - ls);
    const y0 = pad.y + (n.align === 'center' ? free / 2 : n.align === 'right' ? free : 0);
    const len = col.reduce((a, g) => a + g.t.length, 0);
    lines.push({ s: start, e: start + len, x, y0, runs: [], w: 0, top: y0, y: y0, ws: 0 });
    start += len + 1;
    col.forEach((g, i) => {
      const st = styleOf(g.s); const blank = !g.t.trim();
      const o = { s: g.s, e: g.s + g.t.length, t: g.t, st, x, y: y0 + i * adv + (size * 1.08 - asc - desc) / 2 + asc, w: charWidth(g.t, st, size), r: 0, k: 1, line: ci, i: order, blank, top: y0 + i * adv };
      if (chars && !blank) { const c = chars.colors; if (c?.length) o.color = c[order % c.length]; if (chars.rot) o.r = (chars.rot[order % chars.rot.length] * Math.PI) / 180; }
      if (!blank) order++;
      glyphs.push(o);
    });
  });
  return { ...base, lines, glyphs, vertical: true, adv, w: w + pad.x * 2, h: h + pad.y * 2, inner: { x: pad.x, y: pad.y, w, h } };
}

/** 내용이 바뀐 뒤 상자 크기를 다시 맞춘다. 정렬 기준 쪽은 제자리에 둔다 */
export function reflow(n) {
  const L = layoutText(n);
  const w = n.autoW || n.vertical || n.bend ? L.w : n.w;
  const { h } = L;
  if (Math.abs(w - n.w) < 0.01 && Math.abs(h - n.h) < 0.01) return n;
  const next = { ...n, w, h };
  const k = n.align === 'center' || n.bend ? 0.5 : n.align === 'right' ? 1 : 0;
  const ax = n.vertical ? 1 : k; const ay = n.bend ? (n.bend > 0 ? 0 : 1) : 0;
  const a = apply(nodeMatrix(n), n.w * ax, n.h * ay);
  const b = apply(nodeMatrix(next), w * ax, h * ay);
  next.x += a[0] - b[0];
  next.y += a[1] - b[1];
  return next;
}

// ── 커서 ───────────────────────────────────────────────────────────────────
export function lineOf(L, i) {
  let k = 0;
  L.lines.forEach((l, j) => { if (i >= l.s) k = j; });
  return k;
}
function xInLine(L, l, i) {
  let x = l.x;
  for (const r of l.runs) {
    if (i <= r.s) return r.x;
    if (i <= r.e) return r.x + runWidth(r.t.slice(0, i - r.s), r.st, L.size, L.ls) + l.ws * (r.t.slice(0, i - r.s).match(/ /g) || []).length;
    x = r.x + r.w;
  }
  return x;
}
/** 커서 선분 [x0,y0,x1,y1] (요소 좌표) */
export function caretLine(L, i) {
  const li = lineOf(L, i);
  const l = L.lines[li];
  if (!L.glyphs) {
    const x = xInLine(L, l, i);
    const mid = l.top + L.lineH / 2; const half = Math.min(L.lineH, L.size * 1.2) / 2;
    return [x, mid - half, x, mid + half];
  }
  const inLine = L.glyphs.filter((g) => g.line === li);
  let g = inLine.find((q) => q.s >= i); let side = -1;
  if (!g) { g = inLine[inLine.length - 1]; side = 1; }
  if (L.vertical) {
    const y = g ? (side < 0 ? g.top : g.top + L.adv - L.ls) : l.y0;
    return [l.x - L.size * 0.55, y, l.x + L.size * 0.55, y];
  }
  if (!g) return [l.x, l.top, l.x, l.top + L.lineH];
  const c = Math.cos(g.r); const s = Math.sin(g.r); const px = (side * g.w) / 2;
  const at = (y) => [g.x + px * c - y * s, g.y + px * s + y * c];
  return [...at(-L.size * 0.9), ...at(L.size * 0.22)];
}
/** 선택 영역을 이루는 사각형들 → [[[x,y]×4]] */
export function selectionQuads(L, s, e) {
  const out = [];
  if (!L.glyphs) {
    for (const l of L.lines) {
      const a = Math.max(s, l.s); const b = Math.min(e, l.e);
      if (a > b || (a === b && !(l.s === l.e && s <= l.s && e > l.e))) continue;
      const x0 = xInLine(L, l, a); const x1 = Math.max(xInLine(L, l, b), x0 + (a === b ? L.size * 0.25 : 0));
      out.push([[x0, l.top], [x1, l.top], [x1, l.top + L.lineH], [x0, l.top + L.lineH]]);
    }
    return out;
  }
  for (const g of L.glyphs) {
    if (g.s < s || g.s >= e) continue;
    const c = Math.cos(g.r); const q = Math.sin(g.r); const hw = Math.max(g.w, L.size * 0.2) / 2;
    out.push([[-hw, -L.size * 0.92], [hw, -L.size * 0.92], [hw, L.size * 0.24], [-hw, L.size * 0.24]].map(([x, y]) => [g.x + x * c - y * q, g.y + x * q + y * c]));
  }
  return out;
}
/** 좌표에서 가장 가까운 글자 사이 위치 */
export function indexAt(L, x, y) {
  if (L.glyphs) {
    let best = null; let bd = Infinity;
    for (const g of L.glyphs) {
      const cy = L.vertical ? g.top + L.adv / 2 : g.y - L.size * 0.35;
      const d = Math.hypot(g.x - x, cy - y);
      if (d < bd) { bd = d; best = g; }
    }
    if (!best) return 0;
    const after = L.vertical ? y > best.top + L.adv / 2 : (x - best.x) * Math.cos(best.r) + (y - best.y) * Math.sin(best.r) > 0;
    return after ? best.e : best.s;
  }
  const li = Math.max(0, Math.min(L.lines.length - 1, Math.floor((y - L.pad.y) / L.lineH)));
  const l = L.lines[li];
  let best = l.s; let bd = Infinity;
  const vis = L.text.slice(l.s, l.e);
  for (const i of [...graphemes(vis).map((g) => l.s + g.s), l.e]) {
    const d = Math.abs(xInLine(L, l, i) - x);
    if (d < bd) { bd = d; best = i; }
  }
  // 자동 줄바꿈된 줄의 맨 끝은 다음 줄의 시작과 같은 자리라 한 칸 앞에 둔다
  if (!l.last && best === l.e && l.e > l.s) best -= isSpace(L.text[l.e - 1]) ? 1 : 0;
  return best;
}
/** 위/아래 화살표로 옮겨 갈 위치 */
export function verticalMove(L, i, dir) {
  const [x0, y0, x1, y1] = caretLine(L, i);
  if (L.vertical) return Math.max(0, Math.min(L.text.length, i + dir));
  if (L.glyphs) {
    const li = lineOf(L, i) + dir;
    if (li < 0) return 0;
    if (li >= L.lines.length) return L.text.length;
    const cur = L.lines[li - dir]; const to = L.lines[li];
    return Math.min(to.e, to.s + (i - cur.s));
  }
  const li = lineOf(L, i) + dir;
  if (li < 0) return 0;
  if (li >= L.lines.length) return L.text.length;
  return indexAt(L, (x0 + x1) / 2, (y0 + y1) / 2 + dir * L.lineH);
}

// ── 그리기 ─────────────────────────────────────────────────────────────────
/** 한 줄이 실제로 차지하는 높이 범위 — 그라디언트 기준 상자로 쓴다 */
export const lineBox = (L, l) => [L.inner.x, l.y - L.size * 0.82, L.inner.w, L.size * 1.0];

/**
 * 글자를 한 번 칠한다.
 *   mode: 'fill' | 'stroke',  fill: 채우기,  width: 외곽선 두께(px),  spans: 부분 색을 살릴지
 */
export function drawGlyphs(ctx, L, { mode = 'fill', fill = '#000000', width = 0, join = 'round', dash, spans = false, charColors = false, scale = 1 } = {}) {
  ctx.save();
  ctx.fontKerning = 'normal';
  ctx.textRendering = 'geometricPrecision';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (mode === 'stroke') { ctx.lineWidth = width; ctx.lineJoin = join; ctx.lineCap = join === 'round' ? 'round' : 'butt'; ctx.miterLimit = 3; if (dash) ctx.setLineDash(dash); }
  const put = (t, x, y) => (mode === 'fill' ? ctx.fillText(t, x, y) : ctx.strokeText(t, x, y));
  const paint = (style) => { if (mode === 'fill') ctx.fillStyle = style; else ctx.strokeStyle = style; };
  const solid = typeof fill === 'string';
  if (L.glyphs) {
    if (!solid) {
      // 돌아간 글자들에 그라디언트를 이어서 칠하려면 먼저 흰 글자를 찍고 색을 덮는다
      drawMasked(ctx, L, { mode, width, join, dash }, fill, scale);
      if (!charColors && !spans) { ctx.restore(); return; }
    }
    ctx.letterSpacing = '0px';
    for (const g of L.glyphs) {
      if (g.blank) continue;
      const own = (charColors && g.color) || (spans && g.st.fill);
      if (!solid && !own) continue;
      paint(typeof own === 'string' ? own : own ? toStyle(ctx, own, g.x - g.w / 2, g.y - L.size, g.w, L.size, scale) : fill);
      ctx.save();
      ctx.translate(g.x, g.y);
      if (g.r) ctx.rotate(g.r);
      if (g.k !== 1) ctx.scale(g.k, g.k);
      ctx.font = fontString(g.st, L.size);
      put(g.t, -g.w / 2, 0);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  ctx.letterSpacing = `${L.ls}px`;
  for (const l of L.lines) {
    if (!l.runs.length) continue;
    ctx.wordSpacing = `${l.ws}px`;
    const patterned = !solid && (fill.t === 'pat' || fill.t === 'tex');
    const style = solid ? fill : toStyle(ctx, fill, ...(patterned ? [L.inner.x, L.inner.y, L.inner.w, L.inner.h] : lineBox(L, l)), scale);
    for (const r of l.runs) {
      const own = spans && r.st.fill;
      paint(own ? toStyle(ctx, own, r.x, l.y - L.size, r.w, L.size, scale) : style);
      ctx.font = fontString(r.st, L.size);
      put(r.t, r.x, l.y);
      const w = r.w - (r === l.runs[l.runs.length - 1] ? L.ls : 0);
      const bar = (y) => { const t = L.size * 0.065; if (mode === 'fill') ctx.fillRect(r.x, l.y + y * L.size, w, t); else ctx.strokeRect(r.x, l.y + y * L.size, w, t); };
      if (r.st.underline) bar(0.12);
      if (r.st.strike) bar(-0.32);
    }
  }
  ctx.restore();
}
function drawMasked(ctx, L, opt, fill, scale) {
  const pad = opt.width + L.size;
  const s = Math.min(scale, 4);
  const c = makeCanvas((L.w + pad * 2) * s, (L.h + pad * 2) * s);
  const g = c.getContext('2d');
  g.scale(s, s); g.translate(pad, pad);
  drawGlyphs(g, L, { ...opt, fill: '#ffffff', scale: s });
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = toStyle(g, fill, L.inner.x, L.inner.y, L.inner.w, L.inner.h, s);
  g.fillRect(-pad, -pad, L.w + pad * 2, L.h + pad * 2);
  ctx.drawImage(c, -pad, -pad, L.w + pad * 2, L.h + pad * 2);
}

/** 형광펜처럼 글자 뒤에 깔리는 부분 배경색 */
export function drawHighlights(ctx, L) {
  if (L.glyphs) return;
  for (const l of L.lines) for (const r of l.runs) if (r.st.hl) { ctx.fillStyle = r.st.hl; ctx.fillRect(r.x, l.y - L.size * 0.88, r.w, L.size * 1.12); }
}
