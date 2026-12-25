// 스티커(Fluent Emoji)와 아이콘(Lucide)을 벡터 조각으로 풀어 그린다.
import { ellipsePath, roundRect } from './shapes.js';

const sets = { fe: null, lu: null };
const ops = new Map();
const waiting = new Set();
export const onLibrary = (fn) => { if (sets.fe && sets.lu) fn(); else waiting.add(fn); };

/** 라이브러리 파일을 읽어 둔다: { items: { id: { b: 본문, n: 이름, … } }, size } */
export function setLibrary(prefix, data) {
  sets[prefix] = data;
  if (sets.fe && sets.lu) { for (const fn of waiting) fn(); waiting.clear(); }
}
export const libraryReady = () => !!(sets.fe && sets.lu);
export const libraryItem = (ref) => sets[ref.slice(0, 2)]?.items[ref.slice(3)] || null;
export const library = (prefix) => sets[prefix];

const num = (el, a, d = 0) => { const v = parseFloat(el.getAttribute(a)); return Number.isNaN(v) ? d : v; };
function transformOf(el) {
  const t = el.getAttribute('transform');
  if (!t) return null;
  let m = new DOMMatrix();
  for (const [, name, args] of t.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = args.split(/[\s,]+/).filter(Boolean).map(Number);
    if (name === 'matrix') m = m.multiply(new DOMMatrix(v));
    else if (name === 'translate') m = m.translate(v[0], v[1] || 0);
    else if (name === 'scale') m = m.scale(v[0], v[1] ?? v[0]);
    else if (name === 'rotate') m = m.translate(v[1] || 0, v[2] || 0).rotate(v[0]).translate(-(v[1] || 0), -(v[2] || 0));
  }
  return [m.a, m.b, m.c, m.d, m.e, m.f];
}
const mulM = (a, b) => (!a ? b : !b ? a : [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]);

function parse(body) {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, 'image/svg+xml');
  const out = [];
  const byId = (href) => doc.getElementById(href.replace(/^url\(|\)$/g, '').replace('#', ''));
  // 그라디언트는 가운데 색 하나로 바꾼다 (평면 스티커라 차이가 거의 없다)
  const flat = (c) => { if (!c?.startsWith('url(')) return c; const st = byId(c)?.querySelectorAll('stop'); return st?.length ? st[st.length >> 1].getAttribute('stop-color') : 'none'; };
  const visit = (el, inh) => {
    const a = (k) => el.getAttribute(k);
    const st = {
      fill: flat(a('fill')) ?? inh.fill, stroke: flat(a('stroke')) ?? inh.stroke, sw: a('stroke-width') !== null ? num(el, 'stroke-width', 1) : inh.sw,
      cap: a('stroke-linecap') ?? inh.cap, join: a('stroke-linejoin') ?? inh.join, rule: a('fill-rule') ?? inh.rule,
      op: inh.op * num(el, 'opacity', 1), m: mulM(inh.m, transformOf(el)),
    };
    let d = null;
    switch (el.nodeName) {
      case 'svg': case 'g': for (const c of el.children) visit(c, st); return;
      case 'use': { const t = byId(a('href') || a('xlink:href') || ''); if (t) visit(t, { ...st, m: mulM(st.m, [1, 0, 0, 1, num(el, 'x'), num(el, 'y')]) }); return; }
      case 'path': d = a('d'); break;
      case 'circle': { const r = num(el, 'r'); d = ellipsePath(num(el, 'cx') - r, num(el, 'cy') - r, r * 2, r * 2); break; }
      case 'ellipse': { const rx = num(el, 'rx'); const ry = num(el, 'ry'); d = ellipsePath(num(el, 'cx') - rx, num(el, 'cy') - ry, rx * 2, ry * 2); break; }
      case 'rect': d = roundRect(num(el, 'x'), num(el, 'y'), num(el, 'width'), num(el, 'height'), num(el, 'rx', num(el, 'ry'))); break;
      default: return;
    }
    if (d) out.push({ d, ...st, fo: num(el, 'fill-opacity', 1), path: null });
  };
  visit(doc.documentElement, { fill: '#000000', stroke: 'none', sw: 1, cap: 'butt', join: 'miter', rule: 'nonzero', op: 1, m: null });
  return out;
}
/** 조각 목록 [{ d, fill, stroke, sw, … }]. 아직 라이브러리를 안 읽었으면 null */
export function vectorOps(ref) {
  let list = ops.get(ref);
  if (list) return list;
  const item = libraryItem(ref);
  if (!item) return null;
  list = parse(item.b);
  ops.set(ref, list);
  return list;
}
export const vectorSize = (ref) => sets[ref.slice(0, 2)]?.size || (ref.startsWith('lu:') ? 24 : 32);

/** 스티커에 쓰인 색 목록 (많이 쓰인 순서) */
export function vectorColors(ref) {
  const list = vectorOps(ref) || []; const seen = new Map();
  for (const o of list) for (const c of [o.fill, o.stroke]) if (c && c !== 'none' && c !== 'currentColor') seen.set(c, (seen.get(c) || 0) + o.d.length);
  return [...seen].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

export function paintVector(ctx, n) {
  const list = vectorOps(n.ref);
  if (!list) return false;
  const size = vectorSize(n.ref);
  ctx.save();
  ctx.scale(n.w / size, n.h / size);
  const color = (c) => (c === 'currentColor' ? n.fill || '#1c1c1f' : n.colors?.[c] || c);
  const base = ctx.globalAlpha;
  for (const o of list) {
    o.path ||= new Path2D(o.d);
    ctx.save();
    if (o.m) ctx.transform(...o.m);
    if (o.fill && o.fill !== 'none') { ctx.globalAlpha = base * o.op * o.fo; ctx.fillStyle = color(o.fill); ctx.fill(o.path, o.rule === 'evenodd' ? 'evenodd' : 'nonzero'); }
    if (o.stroke && o.stroke !== 'none') { ctx.globalAlpha = base * o.op; ctx.strokeStyle = color(o.stroke); ctx.lineWidth = o.stroke === 'currentColor' ? n.sw || o.sw : o.sw; ctx.lineCap = o.cap; ctx.lineJoin = o.join; ctx.stroke(o.path); }
    ctx.restore();
  }
  ctx.restore();
  return true;
}
