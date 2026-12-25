// 선·화살표: 모양(곧은/휜/물결…) + 선 종류(실선/점선…) + 양끝 장식
import { clamp } from './util.js';
import { toStyle } from './fill.js';
import { distToSegment } from './geometry.js';

export const LINE_KINDS = { straight: '직선', curve: '곡선', elbow: '꺾인 선', wave: '물결', zigzag: '지그재그', double: '두 줄' };
export const CAPS = { none: '없음', arrow: '화살표', tri: '채운 화살표', circle: '동그라미', ring: '고리', square: '네모', diamond: '마름모', bar: '막대' };
export const DASHES = { solid: '실선', dash: '파선', dot: '점선', long: '긴 파선', mix: '점파선' };
export function dashArray(dash, w) {
  switch (dash) {
    case 'dash': return [w * 3, w * 2.2];
    case 'dot': return [0, w * 2.1];
    case 'long': return [w * 6, w * 3];
    case 'mix': return [w * 5, w * 2.6, 0, w * 2.6];
    default: return [];
  }
}
/** 점선은 둥근 끝이라야 점으로 보인다 */
export const dashCap = (dash, cap = 'butt') => (dash === 'dot' || dash === 'mix' ? 'round' : cap);

/** 화살촉이 달린 끝에서는 물결을 잔잔하게 해서 촉이 똑바로 붙게 한다 */
const calm = (n, t, L, period) => clamp(Math.min(n.cap1 && n.cap1 !== 'none' ? (t * L) / period - 0.75 : 1, n.cap2 && n.cap2 !== 'none' ? ((1 - t) * L) / period - 0.75 : 1), 0, 1);

/** 선이 지나는 점들 (요소 좌표) */
export function linePoints(n) {
  const A = [n.a[0] * n.w, n.a[1] * n.h]; const B = [n.b[0] * n.w, n.b[1] * n.h];
  const dx = B[0] - A[0]; const dy = B[1] - A[1]; const L = Math.hypot(dx, dy) || 1;
  const u = [dx / L, dy / L]; const v = [-u[1], u[0]]; const w = n.stroke.w;
  const at = (t, o) => [A[0] + dx * t + v[0] * o, A[1] + dy * t + v[1] * o];
  switch (n.kind) {
    case 'curve': {
      const c = at(0.5, 2 * (n.bend || 0.25) * L); const N = 72;
      return Array.from({ length: N + 1 }, (_, i) => { const t = i / N; const q = 1 - t; return [q * q * A[0] + 2 * q * t * c[0] + t * t * B[0], q * q * A[1] + 2 * q * t * c[1] + t * t * B[1]]; });
    }
    case 'elbow': return Math.abs(dx) >= Math.abs(dy) ? [A, [A[0] + dx / 2, A[1]], [A[0] + dx / 2, B[1]], B] : [A, [A[0], A[1] + dy / 2], [B[0], A[1] + dy / 2], B];
    case 'wave': {
      const period = Math.max(w * 5, 12); const waves = Math.max(1, Math.round(L / period)); const amp = Math.max(w * 1.2, 3.5); const N = Math.min(1600, waves * 16);
      return Array.from({ length: N + 1 }, (_, i) => at(i / N, Math.sin((i / N) * waves * Math.PI * 2) * amp * calm(n, i / N, L, period)));
    }
    case 'zigzag': {
      const period = Math.max(w * 4, 12); const k = Math.max(1, Math.round(L / period)) * 2; const amp = Math.max(w * 1.3, 4);
      return Array.from({ length: k + 1 }, (_, i) => at(i / k, i === 0 || i === k ? 0 : (i % 2 ? -amp : amp) * calm(n, i / k, L, period)));
    }
    default: return [A, B];
  }
}
/** 휜 선의 가운데 손잡이 위치 */
export function bendPoint(n) {
  const A = [n.a[0] * n.w, n.a[1] * n.h]; const B = [n.b[0] * n.w, n.b[1] * n.h]; const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; const o = n.kind === 'curve' ? (n.bend || 0.25) * L : 0;
  return [(A[0] + B[0]) / 2 - ((B[1] - A[1]) / L) * o, (A[1] + B[1]) / 2 + ((B[0] - A[0]) / L) * o];
}

/** 앞뒤를 길이만큼 잘라 낸다 (화살촉이 선 위에 겹치지 않게) */
function trim(pts, head, tail) {
  const cut = (list, len) => {
    if (len <= 0) return list;
    const out = list.slice();
    while (out.length > 1) {
      const [a, b] = out; const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > len) { out[0] = [a[0] + ((b[0] - a[0]) * len) / d, a[1] + ((b[1] - a[1]) * len) / d]; return out; }
      if (out.length === 2) return out;
      len -= d; out.shift();
    }
    return out;
  };
  return cut(cut(pts, head).slice().reverse(), tail).reverse();
}
const CAP_LEN = { tri: 0.8, diamond: 0.5, ring: 0.5, circle: 0.3, square: 0.3, arrow: 0.12 };
export const capSize = (w) => w * 3.2 + 2;

function paintCap(g, kind, x, y, a, w, style) {
  const s = capSize(w);
  g.save(); g.translate(x, y); g.rotate(a); g.setLineDash([]); g.fillStyle = style; g.strokeStyle = style; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  switch (kind) { // 선 끝은 (0,0), 진행 방향은 +x
    case 'arrow': g.moveTo(-s, -s * 0.72); g.lineTo(-w * 0.35, 0); g.lineTo(-s, s * 0.72); g.stroke(); break;
    case 'tri': g.lineWidth = w * 0.5; g.moveTo(-w * 0.35, 0); g.lineTo(-s * 1.15, -s * 0.62); g.lineTo(-s * 1.15, s * 0.62); g.closePath(); g.fill(); g.stroke(); break;
    case 'circle': g.arc(0, 0, s * 0.5, 0, 7); g.fill(); break;
    case 'ring': g.lineWidth = w * 0.8; g.arc(0, 0, s * 0.5 - w * 0.2, 0, 7); g.stroke(); break;
    case 'square': g.rect(-s * 0.45, -s * 0.45, s * 0.9, s * 0.9); g.fill(); break;
    case 'diamond': g.moveTo(-s * 0.65, 0); g.lineTo(0, -s * 0.65); g.lineTo(s * 0.65, 0); g.lineTo(0, s * 0.65); g.closePath(); g.fill(); break;
    case 'bar': g.moveTo(0, -s * 0.65); g.lineTo(0, s * 0.65); g.stroke(); break;
    default:
  }
  g.restore();
}

export function paintLine(g, n, S = 1) {
  const { w } = n.stroke; const pts = linePoints(n);
  const style = toStyle(g, n.stroke.c, Math.min(0, n.w), Math.min(0, n.h), Math.max(n.w, 1), Math.max(n.h, 1), S);
  const s = capSize(w); const body = trim(pts, (CAP_LEN[n.cap1] || 0) * s, (CAP_LEN[n.cap2] || 0) * s);
  g.save();
  g.strokeStyle = style; g.lineJoin = n.kind === 'zigzag' ? 'miter' : 'round'; g.lineCap = dashCap(n.stroke.dash, n.stroke.cap || 'butt'); g.setLineDash(dashArray(n.stroke.dash, w)); g.lineWidth = w;
  const draw = (list) => { g.beginPath(); list.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); };
  if (n.kind === 'double') {
    const [a, b] = body; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const ox = (-(b[1] - a[1]) / L) * w * 1.1; const oy = ((b[0] - a[0]) / L) * w * 1.1;
    g.lineWidth = w * 0.8; draw([[a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]]); draw([[a[0] - ox, a[1] - oy], [b[0] - ox, b[1] - oy]]);
  } else draw(body);
  g.restore();
  const ang = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]); const N = pts.length; const back = n.kind === 'wave' || n.kind === 'zigzag' ? N - 1 : Math.min(N - 1, n.kind === 'curve' ? 4 : 1);
  if (n.cap1 && n.cap1 !== 'none') paintCap(g, n.cap1, pts[0][0], pts[0][1], ang(pts[back], pts[0]), w, style);
  if (n.cap2 && n.cap2 !== 'none') paintCap(g, n.cap2, pts[N - 1][0], pts[N - 1][1], ang(pts[N - 1 - back], pts[N - 1]), w, style);
}
export const lineOverflow = (n) => capSize(n.stroke.w) + (n.kind === 'curve' ? Math.abs(n.bend || 0.25) * Math.hypot(n.w, n.h) : 0) + n.stroke.w * 2 + 6;
export function lineDistance(n, x, y) {
  const pts = linePoints(n); let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, distToSegment(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return best;
}
/** 두 번째 점을 각도 단위로 맞춘다 (Shift) */
export function snapAngle(x0, y0, x1, y1, step = 15) {
  const a = Math.round((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI / step) * step; const r = (a * Math.PI) / 180; const L = clamp(Math.hypot(x1 - x0, y1 - y0), 0, 1e6);
  return [x0 + Math.cos(r) * L, y0 + Math.sin(r) * L];
}
