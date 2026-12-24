// 붓 획 그리기. 한 획은 [x, y, 필압, x, y, 필압, …] 로 펼친 숫자 배열이다.
import { getStroke } from 'perfect-freehand';
import { clamp, rng } from './util.js';
import { hsv, lighten, mix } from './color.js';
import { textureTile } from './textures.js';
import { shapePath } from './shapes.js';

export const BRUSHES = {
  pen: '펜', pencil: '연필', brush: '붓', marker: '마커', highlighter: '형광펜', calligraphy: '캘리그래피', crayon: '크레용', spray: '스프레이',
  neon: '네온 펜', rainbow: '무지개 펜', dotted: '점선 펜', stamp: '스티커 도장', pixel: '픽셀 펜',
};
export const STAMPS = [
  ['star', '별'], ['heart', '하트'], ['daisy', '꽃'], ['sparkle', '반짝'], ['drop', '물방울'], ['leaf', '잎'], ['moon', '달'], ['cloud', '구름'], ['bolt', '번개'], ['ellipse', '점'], ['clover', '클로버'], ['check', '체크'],
];
const stampShape = (id) => (id === 'clover' ? 'club' : id);

const points = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 3) out.push([flat[i], flat[i + 1], flat[i + 2]]); return out; };

/** 가운데점 이차 곡선으로 매끄러운 중심선 */
export function centerLine(pts) {
  const p = new Path2D();
  if (!pts.length) return p;
  p.moveTo(pts[0][0], pts[0][1]);
  if (pts.length < 3) { const e = pts[pts.length - 1]; p.lineTo(e[0] + 0.01, e[1]); return p; }
  for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const e = pts[pts.length - 1];
  p.lineTo(e[0], e[1]);
  return p;
}
function outline(pts, opt) {
  const poly = getStroke(pts, opt);
  const p = new Path2D();
  if (poly.length < 2) return p;
  p.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) p.quadraticCurveTo(poly[i][0], poly[i][1], (poly[i][0] + poly[(i + 1) % poly.length][0]) / 2, (poly[i][1] + poly[(i + 1) % poly.length][1]) / 2);
  p.closePath();
  return p;
}
/** 획을 따라 일정 간격으로 놓인 점 [x, y, 각도, 누적거리] */
function along(pts, gap) {
  const out = []; let next = 0; let run = 0;
  if (pts.length === 1) return [[pts[0][0], pts[0][1], 0, 0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i]; const l = Math.hypot(bx - ax, by - ay);
    if (!l) continue;
    const a = Math.atan2(by - ay, bx - ax);
    while (next <= run + l) { const t = (next - run) / l; out.push([ax + (bx - ax) * t, ay + (by - ay) * t, a, next]); next += gap; }
    run += l;
  }
  return out.length ? out : [[pts[0][0], pts[0][1], 0, 0]];
}

const PAINT = {
  pen(g, pts, o) { g.fillStyle = o.color; g.fill(outline(pts, { size: o.size, thinning: 0.12, smoothing: 0.6, streamline: 0.45, simulatePressure: !o.pressure })); },
  brush(g, pts, o) { g.fillStyle = o.color; g.fill(outline(pts, { size: o.size * 1.25, thinning: 0.72, smoothing: 0.6, streamline: 0.4, simulatePressure: !o.pressure, start: { taper: o.size * 1.5 }, end: { taper: o.size * 3.2 } })); },
  pencil(g, pts, o) {
    const r = rng(o.seed); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.createPattern(textureTile('crayon', o.color), 'repeat');
    for (let k = 0; k < 3; k++) { const jx = (r() - 0.5) * o.size * 0.35; const jy = (r() - 0.5) * o.size * 0.35; g.lineWidth = o.size * (0.75 - k * 0.18); g.globalAlpha = o.alpha * (0.85 - k * 0.2); g.save(); g.translate(jx, jy); g.stroke(centerLine(pts)); g.restore(); }
  },
  marker(g, pts, o) { g.strokeStyle = o.color; g.lineWidth = o.size; g.lineCap = 'square'; g.lineJoin = 'round'; g.globalAlpha = o.alpha * 0.92; g.stroke(centerLine(pts)); },
  highlighter(g, pts, o) { g.globalCompositeOperation = o.flat ? 'source-over' : 'multiply'; g.strokeStyle = o.color; g.lineWidth = o.size * 1.6; g.lineCap = 'butt'; g.lineJoin = 'round'; g.globalAlpha = o.alpha * 0.5; g.stroke(centerLine(pts)); },
  calligraphy(g, pts, o) {
    // 비스듬한 납작펜: 이웃한 두 펜촉 선분 사이를 채운다
    const a = -Math.PI / 4; const hx = (Math.cos(a) * o.size) / 2; const hy = (Math.sin(a) * o.size) / 2; g.fillStyle = o.color; g.beginPath();
    const q = along(pts, Math.max(0.6, o.size * 0.08));
    if (q.length < 2) q.push([q[0][0] + 0.5, q[0][1] + 0.5]);
    for (let i = 1; i < q.length; i++) { const [ax, ay] = q[i - 1]; const [bx, by] = q[i]; const flip = hx * (by - ay) - hy * (bx - ax) > 0; const P = [[ax - hx, ay - hy], [ax + hx, ay + hy], [bx + hx, by + hy], [bx - hx, by - hy]]; if (flip) P.reverse(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.lineTo(...P[2]); g.lineTo(...P[3]); g.closePath(); }
    g.fill(); g.lineWidth = Math.max(0.6, o.size * 0.06); g.strokeStyle = o.color; g.lineJoin = 'round'; g.stroke();
  },
  crayon(g, pts, o) {
    const r = rng(o.seed); g.lineCap = 'round'; g.lineJoin = 'round'; const p = g.createPattern(textureTile('crayon', o.color), 'repeat'); p.setTransform(new DOMMatrix([0.8, 0, 0, 0.8, 0, 0])); g.strokeStyle = p;
    for (let k = 0; k < 4; k++) { g.lineWidth = o.size * (1 - k * 0.12); g.globalAlpha = o.alpha * 0.62; g.save(); g.translate((r() - 0.5) * o.size * 0.3, (r() - 0.5) * o.size * 0.3); g.stroke(centerLine(pts)); g.restore(); }
  },
  spray(g, pts, o) {
    const r = rng(o.seed); g.fillStyle = o.color; const R = o.size * 1.5; const n = clamp(Math.round(o.size * 1.1), 10, 60); g.beginPath();
    for (const [x, y] of along(pts, Math.max(1.5, o.size * 0.28))) for (let i = 0; i < n; i++) { const a = r() * 6.283; const d = R * r() ** 0.8; const s = Math.max(0.35, o.size * 0.022) * (0.5 + r()); g.moveTo(x + Math.cos(a) * d + s, y + Math.sin(a) * d); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, 6.283); }
    g.globalAlpha = o.alpha * 0.75; g.fill();
  },
  neon(g, pts, o) {
    const p = centerLine(pts); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, b, a] of [[1.1, 2.6, 0.55], [0.8, 1.1, 0.9]]) { g.save(); g.shadowColor = o.color; g.shadowBlur = o.size * b * o.S; g.globalAlpha = o.alpha * a; g.strokeStyle = o.color; g.lineWidth = o.size * w; g.stroke(p); g.restore(); }
    g.strokeStyle = lighten(o.color, 0.82); g.lineWidth = o.size * 0.42; g.stroke(p);
  },
  rainbow(g, pts, o) {
    const q = along(pts, Math.max(1, o.size * 0.22)); g.lineCap = 'round'; g.lineWidth = o.size;
    if (q.length === 1) { g.fillStyle = hsv(0, 0.8, 1); g.beginPath(); g.arc(q[0][0], q[0][1], o.size / 2, 0, 7); g.fill(); }
    for (let i = 1; i < q.length; i++) { g.strokeStyle = hsv((q[i][3] / (o.size * 14)) * 360, 0.78, 1); g.beginPath(); g.moveTo(q[i - 1][0], q[i - 1][1]); g.lineTo(q[i][0], q[i][1]); g.stroke(); }
  },
  dotted(g, pts, o) { g.strokeStyle = o.color; g.lineWidth = o.size; g.lineCap = o.dash === 'dash' ? 'butt' : 'round'; g.setLineDash(o.dash === 'dash' ? [o.size * 2.6, o.size * 1.5] : [0, o.size * 1.9]); g.stroke(centerLine(pts)); },
  stamp(g, pts, o) {
    const r = rng(o.seed); const s = o.size * 1.6; const kind = stampShape(o.stamp || 'star'); const cols = [o.color, o.color2 || lighten(o.color, 0.35), mix(o.color, o.color2 || '#ffffff', 0.5)]; let i = 0;
    for (const [x, y] of along(pts, s * 1.25)) { const k = s * (0.7 + r() * 0.55); g.save(); g.translate(x + (r() - 0.5) * s * 0.4, y + (r() - 0.5) * s * 0.4); g.rotate((r() - 0.5) * 1.1); g.fillStyle = cols[i++ % 3]; g.translate(-k / 2, -k / 2); g.fill(new Path2D(shapePath(kind, k, k))); g.restore(); }
  },
  pixel(g, pts, o) { const s = Math.max(1, o.size); g.fillStyle = o.color; const seen = new Set(); for (const [x, y] of along(pts, s * 0.4)) { const cx = Math.floor((x + o.ox) / s); const cy = Math.floor((y + o.oy) / s); const k = `${cx},${cy}`; if (seen.has(k)) continue; seen.add(k); g.fillRect(cx * s - o.ox, cy * s - o.oy, s, s); } },
};

/** 획이 상자 밖으로 번지는 여유 */
export const strokeOverflow = (n) => n.size * ({ neon: 3.2, spray: 1.7, stamp: 1.8, highlighter: 1, brush: 1 }[n.brush] || 0.9) + 2;

/** draw 요소를 그린다 (요소 좌표계, S 는 화면 배율) */
export function paintDraw(ctx, n, S) {
  const kx = n.w / (n.bw || 1) || 1; const ky = n.h / (n.bh || 1) || 1;
  ctx.save();
  ctx.scale(kx, ky);
  const o = { color: n.color, color2: n.color2, size: n.size, alpha: ctx.globalAlpha, seed: n.seed || 1, S: S * Math.sqrt(Math.abs(kx * ky)), dash: n.dash, stamp: n.stamp, pressure: n.pressure, ox: n.ox || 0, oy: n.oy || 0, flat: n.flat };
  n.strokes.forEach((flat, i) => {
    const pts = points(flat);
    if (!pts.length) return;
    ctx.save();
    (PAINT[n.brush] || PAINT.pen)(ctx, pts, { ...o, seed: o.seed + i * 13 });
    ctx.restore();
  });
  ctx.restore();
}

/** 화면 좌표로 모은 획들 → 상자에 맞춘 draw 요소 속성 */
export function drawBox(strokes, size) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of strokes) for (let i = 0; i < s.length; i += 3) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); }
  const p = size / 2; x0 -= p; y0 -= p; x1 += p; y1 += p;
  const w = Math.max(1, x1 - x0); const h = Math.max(1, y1 - y0);
  const r2 = (v) => Math.round(v * 100) / 100;
  return { x: x0, y: y0, w, h, bw: w, bh: h, ox: x0, oy: y0, strokes: strokes.map((s) => s.map((v, i) => (i % 3 === 0 ? r2(v - x0) : i % 3 === 1 ? r2(v - y0) : r2(v)))) };
}
