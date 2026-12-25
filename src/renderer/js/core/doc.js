// 문서 모델: 만들기·찾기·바꾸기.  모든 변경은 새 객체를 돌려준다(실행취소가 공짜로 된다).
import { uid } from './util.js';
import { SHAPES, shapeRatio } from './shapes.js';
import { reflow } from './text.js';
import { IDENTITY, apply, boundsOf, mul, nodeBounds, nodeMatrix, unionBounds } from './geometry.js';

export const newPage = (o = {}) => ({ id: uid('p'), bg: '#ffffff', nodes: [], guides: { v: [], h: [] }, ...o });
export const newDoc = (o = {}) => ({ id: uid('d'), title: '제목 없는 디자인', width: 1080, height: 1080, unit: 'px', pages: [newPage()], ...o });

const base = (type, name, o) => ({ id: uid(), type, name, x: 0, y: 0, w: 100, h: 100, rot: 0, opacity: 1, ...o });

export const make = {
  shape: (shape, o = {}) => base('shape', '도형', { shape, p: {}, fill: '#ff5a3c', stroke: null, w: 200 * Math.min(1, shapeRatio(shape)) || 200, h: 200 / Math.max(1, shapeRatio(shape)), ...o }),
  text: (text, o = {}) => reflow(base('text', '글자', { text, font: 'Pretendard', size: 60, weight: 700, fill: '#1c1c1f', align: 'left', lh: 1.3, ls: 0, autoW: true, spans: [], fx: null, w: 10, h: 10, ...o })),
  line: (x1, y1, x2, y2, o = {}) => base('line', '선', { ...lineBox(x1, y1, x2, y2), kind: 'straight', bend: 0, stroke: { c: '#1c1c1f', w: 6 }, cap1: 'none', cap2: 'none', ...o }),
  image: (asset, o = {}) => base('image', '사진', { asset, crop: { cx: 0.5, cy: 0.5, z: 1 }, mask: null, frame: null, adj: {}, filter: null, fstr: 100, stroke: null, ...o }),
  svg: (ref, o = {}) => base('svg', ref.startsWith('lu:') ? '아이콘' : '스티커', { ref, colors: {}, ...(ref.startsWith('lu:') && { fill: '#1c1c1f', sw: 2 }), ...o }),
  path: (d, vw, vh, o = {}) => base('path', '그린 도형', { d, vw, vh, w: vw, h: vh, fill: 'none', stroke: { c: '#1c1c1f', w: 6 }, ...o }),
  draw: (brush, o = {}) => base('draw', '그림', { brush, color: '#1c1c1f', size: 12, strokes: [], bw: 1, bh: 1, seed: 1, ...o }),
  table: (rows, cols, o = {}) => base('table', '표', { rows, cols, cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ t: '' }))), font: 'Pretendard', size: 24, weight: 500, color: '#1c1c1f', align: 'center', line: { c: '#c9ccd3', w: 2 }, fill: '#ffffff', head: '#2b2f38', headColor: '#ffffff', zebra: '#f4f5f8', w: 600, h: 320, ...o }),
  chart: (kind, o = {}) => base('chart', '차트', { kind, data: [], colors: null, font: 'Pretendard', color: '#3a3d45', values: true, grid: true, title: '', w: 600, h: 400, ...o }),
  qr: (text, o = {}) => base('qr', 'QR 코드', { text, fill: '#111111', bg: '#ffffff', style: 'square', w: 260, h: 260, ...o }),
  barcode: (text, o = {}) => base('barcode', '바코드', { text, format: 'CODE128', fill: '#111111', bg: '#ffffff', label: true, w: 360, h: 160, ...o }),
  group: (children, o = {}) => groupOf(children, o),
};

/** 두 끝점 → 상자 + 끝점의 상자 안 비율 */
export function lineBox(x1, y1, x2, y2) {
  const x = Math.min(x1, x2); const y = Math.min(y1, y2);
  return { x, y, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), a: [x1 <= x2 ? 0 : 1, y1 <= y2 ? 0 : 1], b: [x1 <= x2 ? 1 : 0, y1 <= y2 ? 1 : 0] };
}
/** 선의 두 끝점 (부모 좌표) */
export function lineEnds(n) {
  const m = nodeMatrix(n);
  return [apply(m, n.a[0] * n.w, n.a[1] * n.h), apply(m, n.b[0] * n.w, n.b[1] * n.h)];
}

function groupOf(children, o = {}) {
  const b = unionBounds(children.map((c) => nodeBounds(c)));
  return base('group', '그룹', { ...b, children: children.map((c) => ({ ...c, x: c.x - b.x, y: c.y - b.y })), ...o });
}

// ── 찾기 ────────────────────────────────────────────────────────────────────
/** id 로 요소를 찾아 { node, parents: [바깥 그룹 … 안쪽 그룹] } 을 돌려준다 */
export function findNode(nodes, id, parents = []) {
  for (const n of nodes) {
    if (n.id === id) return { node: n, parents };
    if (n.children) {
      const hit = findNode(n.children, id, [...parents, n]);
      if (hit) return hit;
    }
  }
  return null;
}
export const parentMatrix = (parents) => parents.reduce((m, p) => mul(m, nodeMatrix(p)), IDENTITY);
export function* walk(nodes) {
  for (const n of nodes) { yield n; if (n.children) yield* walk(n.children); }
}

// ── 바꾸기 ──────────────────────────────────────────────────────────────────
/** ids 에 든 요소에만 fn 을 적용한다. fn 이 null 을 돌려주면 지우고, 배열이면 그 자리에 끼운다 */
export function mapNodes(nodes, ids, fn) {
  let changed = false;
  const out = [];
  for (const n of nodes) {
    if (ids.has(n.id)) {
      const r = fn(n);
      if (r !== n) changed = true;
      if (Array.isArray(r)) out.push(...r); else if (r) out.push(r);
    } else if (n.children) {
      const kids = mapNodes(n.children, ids, fn);
      if (kids !== n.children) { changed = true; if (kids.length) out.push(refit({ ...n, children: kids })); } else out.push(n);
    } else out.push(n);
  }
  return changed ? out : nodes;
}

/** 그룹 상자를 자식들에 다시 맞춘다. 화면에서 보이는 위치는 변하지 않는다 */
export function refit(g) {
  const b = unionBounds(g.children.map((c) => nodeBounds(c)));
  if (Math.abs(b.x) < 0.01 && Math.abs(b.y) < 0.01 && Math.abs(b.w - g.w) < 0.01 && Math.abs(b.h - g.h) < 0.01) return g;
  const [cx, cy] = apply(nodeMatrix(g), b.x + b.w / 2, b.y + b.h / 2);
  return { ...g, x: cx - b.w / 2, y: cy - b.h / 2, w: b.w, h: b.h, children: g.children.map((c) => ({ ...c, x: c.x - b.x, y: c.y - b.y })) };
}

const scaleStroke = (s, k) => (s ? { ...s, w: s.w * k } : s);
/** 크기를 k 배로. 글자 크기·선 두께까지 함께 바뀐다. 위치(x,y)도 원점 기준으로 k 배 */
export function scaleNode(n, k) {
  const o = { ...n, x: n.x * k, y: n.y * k, w: n.w * k, h: n.h * k };
  if (n.stroke) o.stroke = scaleStroke(n.stroke, k);
  if (n.shadow) o.shadow = { ...n.shadow, x: n.shadow.x * k, y: n.shadow.y * k, b: n.shadow.b * k };
  if (n.size && n.type !== 'draw') o.size = n.size * k;
  if (n.line) o.line = scaleStroke(n.line, k);
  if (n.children) o.children = n.children.map((c) => scaleNode(c, k));
  return o.type === 'text' ? reflowKeep(o) : o;
}
/** 크기만 바꾼 글상자: 측정 오차로 줄이 바뀌지 않게 상자를 그대로 두고 높이만 맞춘다 */
function reflowKeep(n) {
  const r = reflow(n);
  return r === n ? n : { ...r, x: n.x + (n.w - r.w) / 2, y: n.y + (n.h - r.h) / 2 };
}
export function cloneNode(n) {
  return { ...n, id: uid(), ...(n.children && { children: n.children.map(cloneNode) }) };
}

/** 그룹을 풀어 자식들을 바깥 좌표로 꺼낸다 */
export function ungroup(g) {
  const m = nodeMatrix(g);
  const flips = !!g.flipX !== !!g.flipY;
  return g.children.map((c) => {
    const [cx, cy] = apply(m, c.x + c.w / 2, c.y + c.h / 2);
    let rot = (c.rot || 0) * (flips ? -1 : 1) + (g.rot || 0);
    let flipX = !!c.flipX !== !!g.flipX; const flipY = !!c.flipY !== !!g.flipY;
    if (!flipX) flipX = undefined;
    rot = ((rot % 360) + 360) % 360;
    return { ...c, x: cx - c.w / 2, y: cy - c.h / 2, rot, flipX, flipY: flipY || undefined, opacity: (c.opacity ?? 1) * (g.opacity ?? 1) };
  });
}

export const selectionBounds = (nodes, parent = IDENTITY) => unionBounds(nodes.map((n) => nodeBounds(n, parent)));
export { boundsOf };

export const TYPE_NAME = { shape: '도형', text: '글자', line: '선', image: '사진', svg: '스티커', path: '그린 도형', draw: '붓 그림', table: '표', chart: '차트', qr: 'QR 코드', barcode: '바코드', group: '그룹' };
export function nodeLabel(n) {
  if (n.label) return n.label;
  if (n.type === 'text') return n.text.replace(/\s+/g, ' ').trim().slice(0, 24) || '빈 글상자';
  if (n.type === 'shape' && (!n.name || n.name === '도형')) return SHAPES[n.shape]?.name || '도형';
  return n.name || TYPE_NAME[n.type] || '요소';
}
