// 끌 때 다른 요소·쪽·안내선에 자석처럼 붙이고, 붙은 자리에 안내선을 보여 준다.
import { nodeBounds } from '../core/geometry.js';

/** 붙을 수 있는 세로선(x)·가로선(y) 목록을 모은다. 좌표는 페이지 기준 */
export function collectTargets(store, moving) {
  const { width: W, height: H } = store.size; const x = []; const y = [];
  const put = (list, v, a, b, kind) => list.push({ v, a, b, kind });
  put(x, 0, 0, H, 'page'); put(x, W / 2, 0, H, 'page'); put(x, W, 0, H, 'page'); put(y, 0, 0, W, 'page'); put(y, H / 2, 0, W, 'page'); put(y, H, 0, W, 'page');
  for (const v of store.page.guides?.v || []) put(x, v, 0, H, 'guide');
  for (const v of store.page.guides?.h || []) put(y, v, 0, W, 'guide');
  const m = store.scopeMatrix; const boxes = [];
  for (const n of store.siblings) {
    if (moving.has(n.id) || n.hidden) continue;
    const b = nodeBounds(n, m);
    if (b.w > W * 1.5 || b.h > H * 1.5) continue;
    boxes.push(b);
    put(x, b.x, b.y, b.y + b.h, 'node'); put(x, b.x + b.w / 2, b.y, b.y + b.h, 'node'); put(x, b.x + b.w, b.y, b.y + b.h, 'node');
    put(y, b.y, b.x, b.x + b.w, 'node'); put(y, b.y + b.h / 2, b.x, b.x + b.w, 'node'); put(y, b.y + b.h, b.x, b.x + b.w, 'node');
  }
  return { x, y, boxes };
}
const RANK = { guide: 0, page: 1, node: 2 };
function nearest(list, values, tol) {
  let best = null;
  for (const t of list) for (const v of values) { const d = t.v - v; const a = Math.abs(d); if (a > tol) continue; if (!best || a < Math.abs(best.d) - 0.01 || (Math.abs(a - Math.abs(best.d)) <= 0.01 && RANK[t.kind] < RANK[best.kind])) best = { d, v: t.v, kind: t.kind }; }
  return best;
}
/** 같은 간격으로 놓이는 자리도 찾아 준다 */
function equalGap(boxes, b, axis, tol) {
  const [p, d, q, e] = axis === 'x' ? ['x', 'w', 'y', 'h'] : ['y', 'h', 'x', 'w'];
  const row = boxes.filter((o) => o[q] < b[q] + b[e] && o[q] + o[e] > b[q]).sort((m, n) => m[p] - n[p]);
  let best = null; const take = (delta, gaps) => { if (Math.abs(delta) <= tol && (!best || Math.abs(delta) < Math.abs(best.d))) best = { d: delta, gaps }; };
  for (let i = 0; i < row.length; i++) {
    for (let j = i + 1; j < row.length; j++) {
      const A = row[i]; const B = row[j]; const gap = B[p] - A[p] - A[d];
      if (gap <= 1) continue;
      if (gap > b[d]) { const g = (gap - b[d]) / 2; const at = A[p] + A[d] + g; take(at - b[p], [[A[p] + A[d], at], [at + b[d], B[p]]]); }
      if (j === i + 1) { const right = B[p] + B[d] + gap; take(right - b[p], [[A[p] + A[d], B[p]], [B[p] + B[d], right]]); const left = A[p] - gap - b[d]; take(left - b[p], [[left + b[d], A[p]], [A[p] + A[d], B[p]]]); }
    }
  }
  return best;
}
/** 상자 b 를 옮길 때의 보정값과 그릴 안내선 */
export function snapBox(t, b, tol) {
  const lines = []; let dx = 0; let dy = 0;
  const hx = nearest(t.x, [b.x, b.x + b.w / 2, b.x + b.w], tol); const hy = nearest(t.y, [b.y, b.y + b.h / 2, b.y + b.h], tol);
  if (hx) dx = hx.d; else { const g = equalGap(t.boxes, b, 'x', tol); if (g) { dx = g.d; lines.push({ gap: 'x', gaps: g.gaps, at: b.y + (hy?.d || 0) + b.h / 2 }); } }
  if (hy) dy = hy.d; else { const g = equalGap(t.boxes, b, 'y', tol); if (g) { dy = g.d; lines.push({ gap: 'y', gaps: g.gaps, at: b.x + dx + b.w / 2 }); } }
  const s = { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h };
  if (hx) for (const v of [s.x, s.x + s.w / 2, s.x + s.w]) lines.push(...lineAt(t.x, v, s.y, s.y + s.h, 'x'));
  if (hy) for (const v of [s.y, s.y + s.h / 2, s.y + s.h]) lines.push(...lineAt(t.y, v, s.x, s.x + s.w, 'y'));
  return { dx, dy, lines };
}
function lineAt(list, v, a, b, axis) {
  const hits = list.filter((t) => Math.abs(t.v - v) < 0.05);
  if (!hits.length) return [];
  return [{ axis, v, a: Math.min(a, ...hits.map((h) => h.a)), b: Math.max(b, ...hits.map((h) => h.b)), kind: hits.some((h) => h.kind === 'page') ? 'page' : hits[0].kind }];
}
/** 크기 조절 때: 움직이는 모서리 한 줄만 붙인다 */
export function snapEdge(t, axis, v, tol, a, b) {
  const h = nearest(t[axis], [v], tol);
  return h ? { v: h.v, lines: lineAt(t[axis], h.v, a, b, axis) } : { v, lines: [] };
}
/** 새로 그릴 때 점 하나를 붙인다 */
export function snapPoint(t, x, y, tol) {
  const hx = nearest(t.x, [x], tol); const hy = nearest(t.y, [y], tol); const nx = hx ? hx.v : x; const ny = hy ? hy.v : y;
  return { x: nx, y: ny, lines: [...(hx ? lineAt(t.x, nx, ny, ny, 'x') : []), ...(hy ? lineAt(t.y, ny, nx, nx, 'y') : [])] };
}
