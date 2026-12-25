// 옮기기·크기·회전 계산. 화면이나 상태를 모르는 순수 함수라 따로 시험할 수 있다.
import { clamp, deg, rad } from '../core/util.js';
import { lineBox, lineEnds, scaleNode } from '../core/doc.js';
import { reflow } from '../core/text.js';
import { rotateAround } from '../core/geometry.js';
import { cropFor, visibleRegion } from '../core/render.js';

const MIN = 4;
const spin = (n) => { const r = rad(n.rot || 0); return { cos: Math.cos(r), sin: Math.sin(r) }; };
/** 요소 안의 비율 위치(-1~1) → 부모 좌표 */
function spot(n, hx, hy) { const { cos, sin } = spin(n); const x = (hx * n.w) / 2; const y = (hy * n.h) / 2; return [n.x + n.w / 2 + x * cos - y * sin, n.y + n.h / 2 + x * sin + y * cos]; }
/** 요소의 (hx,hy) 자리가 점 p 에 오도록 놓는다 */
function place(n, hx, hy, p) { const [x, y] = spot(n, hx, hy); return { ...n, x: n.x + p[0] - x, y: n.y + p[1] - y }; }

/**
 * 손잡이 (hx,hy) 를 점 p 로 끌었을 때의 새 요소.
 * 모서리는 비율 유지, free(Shift)면 자유롭게. center(Alt)면 가운데를 고정한다. asset 은 사진 원본 크기 {w,h}
 */
export function resizeNode(n, hx, hy, p, { free = false, center = false, asset = null } = {}) {
  const { cos, sin } = spin(n); const anchor = center ? spot(n, 0, 0) : spot(n, -hx, -hy); const dx = p[0] - anchor[0]; const dy = p[1] - anchor[1]; const m = center ? 2 : 1; const lx = (dx * cos + dy * sin) * m; const ly = (-dx * sin + dy * cos) * m;
  const put = (q) => place(q, center ? 0 : -hx, center ? 0 : -hy, anchor);
  if (hx && hy && (!free || ['text', 'svg', 'group', 'qr'].includes(n.type))) {
    const vx = hx * n.w; const vy = hy * n.h; const k = Math.max(MIN / Math.max(n.w, n.h), (lx * vx + ly * vy) / (vx * vx + vy * vy));
    if (['text', 'svg', 'group', 'table'].includes(n.type)) return put({ ...scaleNode({ ...n, x: 0, y: 0, stroke: n.stroke }, k), id: n.id });
    return put({ ...n, w: n.w * k, h: n.h * k });
  }
  let w = hx ? Math.max(MIN, lx * hx) : n.w; const h = hy ? Math.max(MIN, ly * hy) : n.h;
  if (n.type === 'text') {
    w = Math.max(n.size * 0.8, w); const top = center ? spot(n, 0, -1) : spot(n, -hx, -1);
    return place(reflow({ ...n, w, autoW: false }), center ? 0 : -hx, -1, top);
  }
  if (n.type === 'image' && asset && !n.frame && !n.mask && !(hx && hy)) return put(cropSide(n, hx, hy, w, h, asset, center));
  return put({ ...n, w, h });
}
/** 사진 옆면을 끌면 사진은 그대로 두고 창만 넓히거나 좁힌다 */
function cropSide(n, hx, hy, w, h, a, center) {
  const r = visibleRegion(a.w, a.h, n.crop, n.w, n.h); const { s } = r; const sx = n.flipX ? -hx : hx; const sy = n.flipY ? -hy : hy; const vw = w / s; const vh = h / s; let { x, y } = r;
  if (center) { x += (r.w - vw) / 2; y += (r.h - vh) / 2; } else { if (sx < 0) x += r.w - vw; if (sy < 0) y += r.h - vh; }
  if (vw > a.w || vh > a.h) return { ...n, w, h, crop: { ...n.crop, z: 1 } }; // 원본보다 넓어지면 채우도록 확대
  return { ...n, w, h, crop: cropFor(a.w, a.h, { x: clamp(x, 0, a.w - vw), y: clamp(y, 0, a.h - vh), w: vw, h: vh }, w, h) };
}

/** 여러 요소를 상자의 반대쪽 귀를 고정하고 k 배 */
export function resizeMany(list, box, hx, hy, p, center = false) {
  const ox = center ? box.x + box.w / 2 : hx > 0 ? box.x : box.x + box.w; const oy = center ? box.y + box.h / 2 : hy > 0 ? box.y : box.y + box.h; const vx = hx * box.w; const vy = hy * box.h; const m = center ? 2 : 1;
  const k = Math.max(0.02, (((p[0] - ox) * vx + (p[1] - oy) * vy) * m) / (vx * vx + vy * vy || 1));
  return list.map((n) => { const s = scaleNode({ ...n, x: n.x - ox, y: n.y - oy }, k); return { ...s, x: s.x + ox, y: s.y + oy }; });
}
/** 가운데 c 를 중심으로 p0 → p 만큼 돌린 각도. 45도 근처에서는 살짝 붙는다 */
export function rotation(c, p0, p, base, step) {
  let a = base + deg(Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(p0[1] - c[1], p0[0] - c[0])); a = ((a % 360) + 360) % 360;
  if (step) return (Math.round(a / 15) * 15) % 360;
  const near = Math.round(a / 45) * 45; return Math.abs(a - near) < 2.5 ? near % 360 : Math.round(a * 10) / 10;
}
export function rotateMany(list, c, d) { return list.map((n) => { const [x, y] = rotateAround(n.x + n.w / 2, n.y + n.h / 2, c[0], c[1], d); return { ...n, x: x - n.w / 2, y: y - n.h / 2, rot: ((((n.rot || 0) + d) % 360) + 360) % 360 }; }); }

/** 선 끝점을 옮긴다 */
export function moveEnd(n, which, p) { const [a, b] = lineEnds(n); const A = which === 'a' ? p : a; const B = which === 'b' ? p : b; return { ...n, ...lineBox(A[0], A[1], B[0], B[1]), rot: 0, flipX: undefined, flipY: undefined, bend: n.flipX !== n.flipY ? -(n.bend || 0) : n.bend }; }
/** 가운데 손잡이로 선을 휜다 */
export function bendLine(n, p) {
  const [a, b] = lineEnds(n); const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; let k = ((p[0] - (a[0] + b[0]) / 2) * -dy + (p[1] - (a[1] + b[1]) / 2) * dx) / (L * L); k = clamp(k, -2, 2);
  return Math.abs(k) < 0.02 ? { ...n, kind: 'straight', bend: 0 } : { ...n, ...lineBox(a[0], a[1], b[0], b[1]), rot: 0, flipX: undefined, flipY: undefined, kind: 'curve', bend: k };
}
