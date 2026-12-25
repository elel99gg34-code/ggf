// 메뉴·단축키·버튼이 함께 쓰는 편집 동작. 모두 store 하나만 받는다.
import { cloneNode, make, newPage, scaleNode, ungroup as splitGroup, walk } from '../core/doc.js';
import { apply, invert, mul, nodeBounds, nodeMatrix, rotateAround, unionBounds } from '../core/geometry.js';
import { uid } from '../core/util.js';

const free = (s) => s.selected.filter((n) => !n.locked);
const ids = (list) => list.map((n) => n.id);
/** 선택 전체의 바깥 상자 (지금 층의 좌표) */
export const selectionBox = (s) => unionBounds(s.selected.map((n) => nodeBounds(n)));

export function remove(s) {
  const gone = new Set(ids(free(s)));
  if (!gone.size) return;
  s.mapSiblings((list) => list.filter((n) => !gone.has(n.id)), '지우기', { sel: [] });
}
export function duplicate(s, dx = 24, dy = 24) {
  const list = s.selected;
  if (!list.length) return;
  s.add(list.map((n) => ({ ...cloneNode(n), x: n.x + dx, y: n.y + dy, locked: undefined })), '복제');
}
export const selectAll = (s) => s.select(ids(s.siblings.filter((n) => !n.hidden && !n.locked)));

export function group(s) {
  const pick = s.siblings.filter((n) => s.sel.includes(n.id));
  if (pick.length < 2) return;
  const g = make.group(pick); const chosen = new Set(ids(pick));
  s.mapSiblings((list) => { const at = list.findIndex((n) => n.id === pick.at(-1).id); const below = list.slice(0, at).filter((n) => !chosen.has(n.id)); return [...below, g, ...list.slice(at + 1)]; }, '그룹으로 묶기', { sel: [g.id] });
}
export function ungroup(s) {
  const groups = s.selected.filter((n) => n.type === 'group');
  if (!groups.length) return;
  const parts = new Map(groups.map((g) => [g.id, splitGroup(g)]));
  s.mapSiblings((list) => list.flatMap((n) => parts.get(n.id) || [n]), '그룹 풀기', { sel: [...s.selected.filter((n) => n.type !== 'group').map((n) => n.id), ...[...parts.values()].flat().map((n) => n.id)] });
}

export function order(s, dir) {
  const on = new Set(s.sel);
  if (!on.size) return;
  const label = { front: '맨 앞으로', back: '맨 뒤로', up: '앞으로', down: '뒤로' }[dir];
  s.mapSiblings((list) => {
    if (dir === 'front') return [...list.filter((n) => !on.has(n.id)), ...list.filter((n) => on.has(n.id))];
    if (dir === 'back') return [...list.filter((n) => on.has(n.id)), ...list.filter((n) => !on.has(n.id))];
    const a = list.slice();
    if (dir === 'up') { for (let i = a.length - 2; i >= 0; i--) if (on.has(a[i].id) && !on.has(a[i + 1].id)) [a[i], a[i + 1]] = [a[i + 1], a[i]]; } else for (let i = 1; i < a.length; i++) if (on.has(a[i].id) && !on.has(a[i - 1].id)) [a[i], a[i - 1]] = [a[i - 1], a[i]];
    return a.every((n, i) => n === list[i]) ? list : a;
  }, label);
}
/** 레이어 목록에서 끌어 놓기 */
export function moveLayer(s, id, toIndex) {
  s.mapSiblings((list) => { const from = list.findIndex((n) => n.id === id); if (from < 0 || from === toIndex) return list; const a = list.slice(); const [n] = a.splice(from, 1); a.splice(toIndex > from ? toIndex - 1 : toIndex, 0, n); return a; }, '레이어 순서 바꾸기');
}

/** 쪽(하나 골랐을 때) 또는 선택 상자(여럿일 때)에 맞춰 정렬 */
export function align(s, mode, toPage = s.sel.length === 1) {
  const list = free(s);
  if (!list.length) return;
  const { width, height } = s.size; let box = toPage && !s.scope.length ? { x: 0, y: 0, w: width, h: height } : unionBounds(s.selected.map((n) => nodeBounds(n)));
  if (s.scope.length && toPage) { const g = s.find(s.scope.at(-1)); box = { x: 0, y: 0, w: g.w, h: g.h }; }
  s.patch(ids(list), (n) => {
    const b = nodeBounds(n);
    switch (mode) {
      case 'left': return { x: n.x + box.x - b.x };
      case 'center': return { x: n.x + box.x + box.w / 2 - b.x - b.w / 2 };
      case 'right': return { x: n.x + box.x + box.w - b.x - b.w };
      case 'top': return { y: n.y + box.y - b.y };
      case 'middle': return { y: n.y + box.y + box.h / 2 - b.y - b.h / 2 };
      default: return { y: n.y + box.y + box.h - b.y - b.h };
    }
  }, '정렬');
}
/** 간격을 고르게 */
export function distribute(s, axis) {
  const list = free(s).map((n) => ({ n, b: nodeBounds(n) }));
  if (list.length < 3) return;
  const [p, d] = axis === 'x' ? ['x', 'w'] : ['y', 'h'];
  list.sort((a, b) => a.b[p] - b.b[p]);
  const span = list.at(-1).b[p] + list.at(-1).b[d] - list[0].b[p]; const gap = (span - list.reduce((t, o) => t + o.b[d], 0)) / (list.length - 1); let at = list[0].b[p]; const to = new Map();
  for (const o of list) { to.set(o.n.id, at - o.b[p]); at += o.b[d] + gap; }
  s.patch(ids(list.map((o) => o.n)), (n) => ({ [p]: n[p] + to.get(n.id) }), '간격 맞추기');
}
export function nudge(s, dx, dy) { s.patch(ids(free(s)), (n) => ({ x: n.x + dx, y: n.y + dy }), '옮기기', { merge: 'nudge' }); }

export function flip(s, axis) {
  const list = free(s);
  if (!list.length) return;
  const b = unionBounds(list.map((n) => nodeBounds(n))); const cx = b.x + b.w / 2; const cy = b.y + b.h / 2; const key = axis === 'x' ? 'flipX' : 'flipY';
  s.patch(ids(list), (n) => {
    const mx = n.x + n.w / 2; const my = n.y + n.h / 2;
    return { [key]: n[key] ? undefined : true, rot: (360 - (n.rot || 0)) % 360, x: axis === 'x' ? 2 * cx - mx - n.w / 2 : n.x, y: axis === 'y' ? 2 * cy - my - n.h / 2 : n.y };
  }, axis === 'x' ? '좌우 뒤집기' : '위아래 뒤집기');
}
export function rotate(s, deg) {
  const list = free(s);
  if (!list.length) return;
  const b = unionBounds(list.map((n) => nodeBounds(n)));
  s.patch(ids(list), (n) => { const [x, y] = rotateAround(n.x + n.w / 2, n.y + n.h / 2, b.x + b.w / 2, b.y + b.h / 2, deg); return { x: x - n.w / 2, y: y - n.h / 2, rot: ((((n.rot || 0) + deg) % 360) + 360) % 360 }; }, '회전');
}
export function setLock(s, on = !s.selected.every((n) => n.locked)) { s.patch(s.sel, { locked: on || undefined }, on ? '잠그기' : '잠금 풀기'); }
export function setHidden(s, idList, on) { s.patch(idList, { hidden: on || undefined }, on ? '숨기기' : '보이기'); }

/** 쪽에 꽉 차게 */
export function fillPage(s) {
  const n = s.single;
  if (!n || n.locked || s.scope.length) return;
  const { width: W, height: H } = s.size;
  if (n.type === 'image' && !n.frame) { s.patch([n.id], { x: 0, y: 0, w: W, h: H, rot: 0 }, '쪽에 꽉 채우기'); return; }
  const k = Math.min(W / n.w, H / n.h); const m = scaleNode({ ...n, rot: 0 }, k);
  s.patch([n.id], { ...m, x: (W - m.w) / 2, y: (H - m.h) / 2, id: n.id }, '쪽에 맞추기');
}
export function toBackground(s) {
  const n = s.single;
  if (n?.type !== 'image' || !n.asset || s.scope.length) return;
  const photo = { asset: n.asset, crop: { cx: 0.5, cy: 0.5, z: 1 }, adj: n.adj, filter: n.filter, fstr: n.fstr, opacity: 1, flipX: n.flipX };
  s.commit(s.withPage((p) => ({ ...p, photo, nodes: p.nodes.filter((q) => q.id !== n.id) })), '배경으로 넣기', { sel: [] });
}
export function fromBackground(s) {
  const { photo } = s.page;
  if (!photo) return;
  const { width: W, height: H } = s.size; const n = make.image(photo.asset, { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.8, crop: photo.crop, adj: photo.adj || {}, filter: photo.filter, fstr: photo.fstr ?? 100, flipX: photo.flipX });
  s.commit(s.withPage((p) => ({ ...p, photo: undefined, nodes: [n, ...p.nodes] })), '배경 사진 떼기', { sel: [n.id] });
}

// ── 서식 복사 ───────────────────────────────────────────────────────────────
const STYLE = {
  text: ['font', 'weight', 'italic', 'underline', 'strike', 'fill', 'ls', 'lh', 'align', 'caps', 'fx', 'shadow', 'opacity', 'blend', 'size'],
  shape: ['fill', 'fill2', 'stroke', 'shadow', 'opacity', 'blend'], path: ['fill', 'stroke', 'shadow', 'opacity', 'blend'], line: ['stroke', 'cap1', 'cap2', 'kind', 'bend', 'shadow', 'opacity', 'blend'],
  image: ['adj', 'filter', 'fstr', 'stroke', 'shadow', 'opacity', 'blend', 'frameColor'], svg: ['fill', 'sw', 'shadow', 'opacity', 'blend'], draw: ['color', 'color2', 'shadow', 'opacity', 'blend'],
  table: ['font', 'size', 'weight', 'color', 'align', 'line', 'fill', 'head', 'headColor', 'zebra', 'shadow', 'opacity'], chart: ['font', 'color', 'colors', 'values', 'grid', 'shadow', 'opacity'], qr: ['fill', 'bg', 'style', 'shadow', 'opacity'], barcode: ['fill', 'bg', 'shadow', 'opacity'],
};
export function copyStyle(n) { if (!n) return null; const keys = STYLE[n.type] || ['opacity', 'shadow', 'blend']; return { type: n.type, props: Object.fromEntries(keys.map((k) => [k, n[k]])) }; }
/** 종류가 다르면 뜻이 통하는 것(색, 그림자, 투명도)만 옮긴다 */
export function pasteStyle(s, style, idList = s.sel) {
  if (!style || !idList.length) return;
  s.patch(idList, (n) => {
    if (n.type === style.type) { const p = { ...style.props }; if (n.type === 'text') p.spans = []; return p; }
    const allowed = new Set(STYLE[n.type] || ['opacity', 'shadow', 'blend']); const p = {};
    for (const k of ['opacity', 'shadow', 'blend']) if (allowed.has(k)) p[k] = style.props[k];
    const color = style.props.fill ?? style.props.color ?? style.props.stroke?.c;
    if (color) { if (allowed.has('fill')) p.fill = color; else if (allowed.has('color') && typeof color === 'string') p.color = color; else if (allowed.has('stroke') && n.stroke) p.stroke = { ...n.stroke, c: color }; }
    if (allowed.has('stroke') && style.props.stroke && n.type !== 'line' && style.type !== 'line') p.stroke = style.props.stroke;
    return p;
  }, '서식 붙이기');
}

// ── 쪽 ─────────────────────────────────────────────────────────────────────
export function addPage(s, after = s.index, page = newPage({ bg: s.page.bg })) { const pages = s.doc.pages.slice(); pages.splice(after + 1, 0, page); s.commit({ ...s.doc, pages }, '쪽 추가', { index: after + 1, sel: [], scope: [] }); }
export function duplicatePage(s, i = s.index) { const p = s.doc.pages[i]; addPage(s, i, { ...p, id: uid('p'), nodes: p.nodes.map(cloneNode) }); }
export function removePage(s, i = s.index) {
  if (s.doc.pages.length < 2) { s.commit(s.withPage((p) => ({ ...newPage(), id: p.id }), i), '쪽 비우기', { sel: [], scope: [] }); return; }
  const pages = s.doc.pages.filter((_, k) => k !== i); const next = Math.min(i < s.index ? s.index - 1 : s.index, pages.length - 1);
  s.sel = []; s.scope = []; s.commit({ ...s.doc, pages }, '쪽 지우기', { index: next, sel: [], scope: [] }); s.emit('page');
}
export function movePage(s, from, to) {
  if (from === to || to < 0 || to >= s.doc.pages.length) return;
  const pages = s.doc.pages.slice(); const [p] = pages.splice(from, 1); pages.splice(to, 0, p); const current = s.page.id;
  s.commit({ ...s.doc, pages }, '쪽 순서 바꾸기', { index: pages.findIndex((q) => q.id === current) }); s.emit('page');
}
/** 작업 크기를 바꾼다. fit 이면 내용도 새 크기에 맞춰 키우거나 줄인다 */
export function resizeDoc(s, width, height, fit = true) {
  const { width: W, height: H } = s.doc; const k = Math.min(width / W, height / H); const dx = (width - W * k) / 2; const dy = (height - H * k) / 2;
  const pages = s.doc.pages.map((p) => ({ ...p, guides: { v: [], h: [] }, nodes: fit ? p.nodes.map((n) => { const covers = !n.rot && n.x <= 1 && n.y <= 1 && n.x + n.w >= W - 1 && n.y + n.h >= H - 1 && (n.type === 'shape' || n.type === 'image') && !n.frame; if (covers) return { ...n, x: 0, y: 0, w: width, h: height }; const m = scaleNode(n, k); return { ...m, x: m.x + dx, y: m.y + dy }; }) : p.nodes }));
  s.commit({ ...s.doc, width, height, pages }, '크기 바꾸기', { sel: [], scope: [] }); s.emit('page');
}

/** 다른 층(그룹 안)에 있는 요소의 페이지 좌표 상자 */
export function pageBounds(s, n) { return nodeBounds(n, s.scopeMatrix); }
/** 페이지 좌표 → 지금 층의 좌표 */
export const toScope = (s, x, y) => apply(invert(s.scopeMatrix), x, y);
export const worldMatrix = (s, n) => mul(s.scopeMatrix, nodeMatrix(n));
/** 문서 전체에서 쓰인 색을 많이 쓰인 순서로 */
export function documentColors(doc, fillColorsOf) {
  const seen = new Map(); const add = (c) => { if (typeof c === 'string' && c.startsWith('#')) { const k = c.toLowerCase(); seen.set(k, (seen.get(k) || 0) + 1); } };
  for (const p of doc.pages) { fillColorsOf(p.bg).forEach(add); for (const n of walk(p.nodes)) { fillColorsOf(n.fill).forEach(add); if (n.stroke) fillColorsOf(n.stroke.c).forEach(add); add(n.color); } }
  return [...seen].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
