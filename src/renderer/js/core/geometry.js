import { rad } from './util.js';

// 2×3 변환 행렬 [a b c d e f] — canvas 의 setTransform 순서와 같다
export const IDENTITY = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert(m) {
  const d = m[0] * m[3] - m[1] * m[2] || 1e-12;
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
}
export const matrixScale = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

/** 요소의 자기 좌표(왼쪽 위가 0,0) → 부모 좌표 */
export function nodeMatrix(n) {
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  const r = rad(n.rot || 0);
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const sx = n.flipX ? -1 : 1;
  const sy = n.flipY ? -1 : 1;
  const m = [cos * sx, sin * sx, -sin * sy, cos * sy, cx, cy];
  return mul(m, [1, 0, 0, 1, -n.w / 2, -n.h / 2]);
}

export const corners = (n, m = nodeMatrix(n)) => [apply(m, 0, 0), apply(m, n.w, 0), apply(m, n.w, n.h), apply(m, 0, n.h)];

export function boundsOf(points) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** 회전까지 반영한, 부모 좌표에서의 바깥 사각형 */
export const nodeBounds = (n, parent = IDENTITY) => boundsOf(corners(n, mul(parent, nodeMatrix(n))));
export function unionBounds(list) {
  if (!list.length) return { x: 0, y: 0, w: 0, h: 0 };
  return boundsOf(list.flatMap((b) => [[b.x, b.y], [b.x + b.w, b.y + b.h]]));
}
export const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const normRect = (x0, y0, x1, y1) => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });

export function rotateAround(x, y, cx, cy, degrees) {
  const r = rad(degrees);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** 점이 너무 촘촘하면 솎아낸다 (Ramer–Douglas–Peucker) */
export function simplify(points, eps) {
  if (points.length < 3) return points;
  let max = 0;
  let idx = 0;
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i][0], points[i][1], ax, ay, bx, by);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [points[0], points[points.length - 1]];
  return [...simplify(points.slice(0, idx + 1), eps).slice(0, -1), ...simplify(points.slice(idx), eps)];
}
